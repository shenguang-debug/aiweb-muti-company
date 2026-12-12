//! A2A 内核：注册 agent、收发任务、按工作流串起来；交接物是步骤之间的唯一接口。

use serde::Serialize;
use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use crate::agent::Agent;
use crate::types::{
    now_ms, uid, Artifact, Message, Part, Task, TaskStatus, Workflow, WorkflowStep,
};

pub struct Kernel {
    pub agents: BTreeMap<String, Arc<Agent>>,
    pub workflows: BTreeMap<String, Workflow>,
    pub base_url: String,
    tasks: Mutex<HashMap<String, Task>>,
    runs_dir: PathBuf,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StepHandoff {
    pub step_id: String,
    pub agent: String,
    /// 交接物名称
    pub name: String,
    /// 交接物内容
    pub content: String,
    pub task_id: String,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StepRun {
    pub step_id: String,
    pub agent: String,
    pub instruction: String,
    pub handoff: String,
    pub handoff_hint: String,
    pub task_id: String,
    pub output: String,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct WorkflowRun {
    pub run_id: String,
    pub workflow_id: String,
    pub name: String,
    pub status: String,
    pub input: String,
    pub steps: Vec<StepRun>,
    pub handoffs: Vec<StepHandoff>,
    pub error: String,
}

impl Kernel {
    pub fn load(agents_dir: &Path, workflows_dir: &Path, runs_dir: &Path) -> Result<Kernel, String> {
        let mut agents = BTreeMap::new();
        if let Ok(entries) = std::fs::read_dir(agents_dir) {
            for e in entries.flatten() {
                let p = e.path();
                if !p.is_dir() || !p.join("agent.json").exists() {
                    continue;
                }
                let a = Agent::load(&p).map_err(|e| format!("加载 {} 失败：{e}", p.display()))?;
                agents.insert(a.card.id.clone(), Arc::new(a));
            }
        }
        if agents.is_empty() {
            return Err(format!("{} 下没有可用的 agent 目录", agents_dir.display()));
        }
        let mut workflows = BTreeMap::new();
        if let Ok(entries) = std::fs::read_dir(workflows_dir) {
            for e in entries.flatten() {
                let p = e.path();
                if p.extension().and_then(|x| x.to_str()) != Some("json") {
                    continue;
                }
                if let Ok(raw) = std::fs::read_to_string(&p) {
                    if let Ok(w) = serde_json::from_str::<Workflow>(&raw) {
                        workflows.insert(w.id.clone(), w);
                    }
                }
            }
        }
        std::fs::create_dir_all(runs_dir).ok();
        Ok(Kernel {
            agents,
            workflows,
            base_url: String::new(),
            tasks: Mutex::new(HashMap::new()),
            runs_dir: runs_dir.to_path_buf(),
        })
    }

    pub fn cards(&self) -> Vec<serde_json::Value> {
        self.agents
            .values()
            .map(|a| {
                let mut card = a.card.clone();
                card.url = format!("{}/agents/{}", self.base_url.trim_end_matches('/'), card.id);
                serde_json::to_value(card).unwrap_or_default()
            })
            .collect()
    }

    pub fn card(&self, id: &str) -> Option<serde_json::Value> {
        let a = self.agents.get(id)?;
        let mut card = a.card.clone();
        card.url = format!("{}/agents/{}", self.base_url.trim_end_matches('/'), id);
        Some(serde_json::to_value(card).unwrap_or_default())
    }

    pub fn task(&self, id: &str) -> Option<Task> {
        self.tasks.lock().ok()?.get(id).cloned()
    }

    /// A2A message/send：把一条消息交给 agent，同步跑完并落成 Task。
    pub fn dispatch(&self, agent_id: &str, text: &str, context_id: Option<&str>) -> Result<Task, String> {
        let agent = self
            .agents
            .get(agent_id)
            .cloned()
            .ok_or_else(|| format!("没有 agent {agent_id}"))?;
        let now = now_ms();
        let task = Task {
            id: uid("task_"),
            context_id: context_id
                .map(|s| s.to_string())
                .unwrap_or_else(|| uid("ctx_")),
            agent_id: agent_id.to_string(),
            status: TaskStatus {
                state: "submitted".into(),
                message: None,
            },
            artifacts: vec![],
            history: vec![Message::user(text)],
            created_at: now,
            updated_at: now,
        };
        let task_id = task.id.clone();
        self.store(task);
        self.set_state(&task_id, "working", None)?;
        match agent.run(text) {
            Ok(out) => {
                let mut task = self
                    .tasks
                    .lock()
                    .ok()
                    .and_then(|t| t.get(&task_id).cloned())
                    .unwrap_or_else(|| Task {
                        id: task_id.clone(),
                        ..Default::default()
                    });
                task.artifacts.push(Artifact {
                    artifact_id: uid("art_"),
                    name: "answer".into(),
                    parts: vec![Part::text(out.text.clone())],
                });
                if !out.tools.is_empty() {
                    task.artifacts.push(Artifact {
                        artifact_id: uid("art_"),
                        name: "tool-trace".into(),
                        parts: vec![Part::text(
                            serde_json::to_string(&out.tools).unwrap_or_default(),
                        )],
                    });
                }
                task.history.push(Message {
                    role: "agent".into(),
                    message_id: uid("msg_"),
                    parts: vec![Part::text(out.text.clone())],
                    metadata: None,
                });
                task.status = TaskStatus {
                    state: "completed".into(),
                    message: Some(Message {
                        role: "agent".into(),
                        message_id: uid("msg_"),
                        parts: vec![Part::text(out.text)],
                        metadata: None,
                    }),
                };
                task.updated_at = now_ms();
                self.store(task.clone());
                Ok(task)
            }
            Err(e) => {
                self.set_state(&task_id, "failed", Some(&e))?;
                Err(e)
            }
        }
    }

    /// 把步骤产出登记成交接物（写进 Task.artifacts，名字就是交接物名）。
    pub fn attach_handoff(&self, task_id: &str, name: &str, content: &str) {
        if let Ok(mut map) = self.tasks.lock() {
            if let Some(t) = map.get_mut(task_id) {
                t.artifacts.push(Artifact {
                    artifact_id: uid("art_"),
                    name: name.to_string(),
                    parts: vec![Part::text(content.to_string())],
                });
                t.updated_at = now_ms();
            }
        }
    }

    pub fn run_workflow(&self, workflow_id: &str, input: &str) -> Result<WorkflowRun, String> {
        let wf = self
            .workflows
            .get(workflow_id)
            .cloned()
            .ok_or_else(|| format!("没有工作流 {workflow_id}"))?;
        let mut run = WorkflowRun {
            run_id: uid("run_"),
            workflow_id: wf.id.clone(),
            name: wf.name.clone(),
            status: "running".into(),
            input: input.to_string(),
            steps: vec![],
            handoffs: vec![],
            error: String::new(),
        };
        let ctx = uid("ctx_");
        for (idx, step) in wf.steps.iter().enumerate() {
            let next = wf.steps.get(idx + 1);
            let prompt = build_step_prompt(input, step, &run.handoffs, next);
            match self.dispatch(&step.agent, &prompt, Some(&ctx)) {
                Ok(task) => {
                    let output = task
                        .artifacts
                        .iter()
                        .find(|a| a.name == "answer")
                        .map(|a| a.parts.iter().map(|p| p.text.clone()).collect::<Vec<_>>().join("\n"))
                        .unwrap_or_default();
                    let handoff_name = if step.handoff.trim().is_empty() {
                        format!("{} 产出", step.id)
                    } else {
                        step.handoff.clone()
                    };
                    self.attach_handoff(&task.id, &handoff_name, &output);
                    run.handoffs.push(StepHandoff {
                        step_id: step.id.clone(),
                        agent: step.agent.clone(),
                        name: handoff_name.clone(),
                        content: output.clone(),
                        task_id: task.id.clone(),
                    });
                    run.steps.push(StepRun {
                        step_id: step.id.clone(),
                        agent: step.agent.clone(),
                        instruction: step.instruction.clone(),
                        handoff: handoff_name,
                        handoff_hint: step.handoff_hint.clone(),
                        task_id: task.id.clone(),
                        output,
                    });
                }
                Err(e) => {
                    run.status = "failed".into();
                    run.error = format!("步骤 {} 失败：{e}", step.id);
                    break;
                }
            }
        }
        if run.status == "running" {
            run.status = "completed".into();
        }
        let file = self.runs_dir.join(format!("{}.json", run.run_id));
        if let Ok(s) = serde_json::to_string_pretty(&run) {
            let _ = std::fs::write(file, s);
        }
        Ok(run)
    }

    fn store(&self, task: Task) {
        if let Ok(mut map) = self.tasks.lock() {
            map.insert(task.id.clone(), task);
        }
    }

    fn set_state(&self, id: &str, state: &str, message: Option<&str>) -> Result<(), String> {
        let mut map = self.tasks.lock().map_err(|e| e.to_string())?;
        let Some(t) = map.get_mut(id) else {
            return Err(format!("没有任务 {id}"));
        };
        t.status.state = state.into();
        t.status.message = message.map(|m| Message {
            role: "agent".into(),
            message_id: uid("msg_"),
            parts: vec![Part::text(m)],
            metadata: None,
        });
        t.updated_at = now_ms();
        Ok(())
    }
}

fn build_step_prompt(
    input: &str,
    step: &WorkflowStep,
    handoffs: &[StepHandoff],
    next: Option<&WorkflowStep>,
) -> String {
    let mut s = String::new();
    s.push_str(&format!("【本步任务】{}\n\n【原始需求】{}\n", step.instruction, input));
    if !handoffs.is_empty() {
        s.push_str("\n【上游交接物】\n");
        for h in handoffs {
            s.push_str(&format!(
                "- 来自 {}（{}）· {}：\n{}\n",
                h.agent, h.step_id, h.name, h.content
            ));
        }
    }
    let output_name = if step.handoff.trim().is_empty() {
        format!("{} 产出", step.id)
    } else {
        step.handoff.clone()
    };
    s.push_str(&format!("\n【本步交接物】{}\n", output_name));
    if !step.handoff_hint.trim().is_empty() {
        s.push_str(&format!("要求：{}\n", step.handoff_hint));
    }
    if let Some(n) = next {
        s.push_str(&format!(
            "\n下一步是 {}（{}），它需要交接物「{}」。你的输出会原样作为该交接物。\n",
            n.id,
            n.agent,
            if n.handoff.trim().is_empty() { "上一步产出" } else { &n.handoff }
        ));
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    fn prep() -> (PathBuf, PathBuf, PathBuf) {
        use std::sync::atomic::{AtomicUsize, Ordering};
        static SEQ: AtomicUsize = AtomicUsize::new(0);
        let n = SEQ.fetch_add(1, Ordering::Relaxed);
        let base = std::env::temp_dir().join(format!("agentk-kernel-{}-{n}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let agents = base.join("agents");
        let wf = base.join("workflows");
        std::fs::create_dir_all(&wf).unwrap();
        for (id, name) in [("cs", "客服"), ("finance", "财务")] {
            let d = agents.join(id);
            std::fs::create_dir_all(d.join("skills")).unwrap();
            std::fs::write(
                d.join("agent.json"),
                serde_json::json!({
                    "id": id, "name": name, "role": "测试",
                    "model": {"kind": "offline"},
                    "tools": ["memory.write", "memory.search"],
                })
                .to_string(),
            )
            .unwrap();
            std::fs::write(d.join("prompt.md"), format!("你是{name}。")).unwrap();
        }
        std::fs::write(
            wf.join("flow.json"),
            serde_json::json!({
                "id": "flow", "name": "接单流程",
                "steps": [
                    {"id": "s1", "agent": "cs", "instruction": "整理需求", "handoff": "需求摘要", "handoffHint": "客户/产品/数量"},
                    {"id": "s2", "agent": "finance", "instruction": "复核金额", "handoff": "财务结论", "handoffHint": "信用与账期"}
                ]
            })
            .to_string(),
        )
        .unwrap();
        (agents, wf, base.join("runs"))
    }

    #[test]
    fn workflow_passes_handoff_between_agents() {
        let (agents, wf, runs) = prep();
        let k = Kernel::load(&agents, &wf, &runs).unwrap();
        let run = k.run_workflow("flow", "东岭 8 套箱式").unwrap();
        assert_eq!(run.status, "completed");
        assert_eq!(run.handoffs.len(), 2);
        assert_eq!(run.handoffs[0].name, "需求摘要");
        assert!(run.handoffs[0].content.contains("结论"));
        assert!(run.handoffs[1].content.contains("财务"));
        // 交接物进了 Task.artifacts
        let task = k.task(&run.steps[0].task_id).unwrap();
        assert!(task.artifacts.iter().any(|a| a.name == "需求摘要"));
    }

    #[test]
    fn dispatch_creates_task() {
        let (agents, wf, runs) = prep();
        let k = Kernel::load(&agents, &wf, &runs).unwrap();
        let t = k.dispatch("cs", "你好", None).unwrap();
        assert_eq!(t.status.state, "completed");
    }
}
