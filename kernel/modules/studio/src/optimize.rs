//! 规则 / 技能 / 提示词优化器。
//!
//! 依据两类公开资料整理成本地清单：
//! - Claude Agent Skills 最佳实践：name 用 kebab-case、description 写清「做什么 + 何时用」、
//!   指令可扫读、分步骤、给示例、写清失败边界、正文别过长；
//! - 提示词优化清单：目标单句、上下文、约束、输出格式、示例、验证（BIV），
//!   不用「尽量/适当」这类不可判定的词。
//!
//! 默认离线加工（不虚构业务数字，缺阈值给占位符）；Agent 配好供应商后，
//! 同一入口会把清单交给模型改写，失败自动退回离线结果并注明。

use crate::provider;
use crate::ProviderConfig;
use serde::Serialize;
use std::time::Instant;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Optimization {
    pub kind: String,
    pub before: String,
    pub after: String,
    pub notes: Vec<String>,
    pub score_before: u32,
    pub score_after: u32,
    pub provider: String,
    pub ms: f64,
}

const VAGUE: &[&str] = &["尽量", "适当", "合理", "尽快", "专业", "友好一点", "看着办", "大概", "差不多"];

fn score(text: &str) -> u32 {
    let t = text.trim();
    let mut s = 20;
    if t.chars().count() >= 40 {
        s += 15;
    }
    if t.contains("必须") || t.contains("禁止") || t.contains("不") {
        s += 10;
    }
    if t.chars().any(|c| c.is_ascii_digit()) || t.contains("≤") || t.contains("≥") {
        s += 15;
    }
    if t.contains("输出") || t.contains("格式") || t.contains("返回") {
        s += 10;
    }
    if t.contains("如果") || t.contains("当") || t.contains("→") || t.contains("则") {
        s += 10;
    }
    if t.contains("例外") || t.contains("升级") || t.contains("转") {
        s += 10;
    }
    if !VAGUE.iter().any(|w| t.contains(w)) {
        s += 10;
    }
    s.min(100)
}

fn note_vague(text: &str, notes: &mut Vec<String>) {
    let found: Vec<&str> = VAGUE.iter().copied().filter(|w| text.contains(w)).collect();
    if !found.is_empty() {
        notes.push(format!("去掉不可判定的词：{}；改成阈值或明确动作", found.join("、")));
    }
}

fn first_line(text: &str) -> String {
    text.lines()
        .map(|l| l.trim())
        .find(|l| !l.is_empty())
        .unwrap_or("")
        .trim_start_matches(['#', '-', '*', ' '])
        .chars()
        .take(24)
        .collect()
}

fn optimize_rule(input: &str, notes: &mut Vec<String>) -> String {
    let t = input.trim();
    note_vague(t, notes);
    let mut conditions = Vec::new();
    let mut actions = Vec::new();
    for line in t.split(['\n', '。', '；', ';']).map(|s| s.trim()).filter(|s| !s.is_empty()) {
        if line.contains("如果") || line.contains("当") || line.contains("超过") || line.contains("低于") || line.contains("高于") {
            conditions.push(line.trim_start_matches(['-', '*', ' ']).to_string());
        } else if line.contains("→") || line.contains("则") || line.contains("就") || line.contains("要") || line.contains("必须") {
            actions.push(line.trim_start_matches(['-', '*', ' ']).to_string());
        }
    }
    if conditions.is_empty() {
        conditions.push(format!("（触发条件）{}", if t.is_empty() { "客户提出与价格/交期相关的问题" } else { t }));
        notes.push("原规则缺少明确触发条件，已补占位符".into());
    }
    if actions.is_empty() {
        actions.push("（动作）给出可执行的处理，并在回复里说明依据".into());
        notes.push("原规则缺少动作，已补标准动作，请按业务替换".into());
    }
    let has_exception = t.contains("例外") || t.contains("转") || t.contains("升级") || t.contains("否则");
    let has_check = t.contains("验证") || t.contains("检查") || t.contains("复核");
    if !has_exception {
        notes.push("补充了例外与升级路径（不确定 → 转人工/下游）".into());
    }
    if !has_check {
        notes.push("补充了验证条件（输出前自检）".into());
    }
    let mut out = String::new();
    out.push_str("【触发】\n");
    for c in conditions.iter().take(3) {
        out.push_str(&format!("- {c}\n"));
    }
    out.push_str("\n【动作】\n");
    for a in actions.iter().take(4) {
        out.push_str(&format!("- {a}\n"));
    }
    out.push_str("\n【例外与升级】\n");
    out.push_str("- 条件不满足或数据缺失：不猜测，转人工/下游部门，并说明缺什么\n");
    out.push_str("- 与既有规则冲突：以更严格的一条为准，并在备注里写明冲突\n");
    out.push_str("\n【验证】\n");
    out.push_str("- 输出前核对：是否引用了真实数据、是否给了阈值、是否写清下一步\n");
    out
}

fn optimize_skill(input: &str, agent_name: &str, notes: &mut Vec<String>) -> String {
    let t = input.trim();
    note_vague(t, notes);
    let name = if t.is_empty() { "new-skill".to_string() } else { first_line(t) };
    let slug: String = name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_lowercase() } else { '-' })
        .collect::<String>()
        .trim_matches('-')
        .to_string();
    if !slug.is_empty() && slug.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') {
        notes.push(format!("按技能规范补了 name（kebab-case）：{slug}"));
    } else {
        notes.push("name 建议用英文 kebab-case（示例 skill-name）".into());
    }
    notes.push("description 同时写了「做什么」和「何时用」".into());
    notes.push("补了输入、步骤、输出、失败边界与示例——这是技能能被稳定触发和执行的最小集合".into());
    let body = if t.is_empty() {
        "- 输入：（触发时拿到的字段）\n- 步骤：1) 读取输入 2) 按规则判断 3) 产出结果\n- 输出：（字段与格式）".to_string()
    } else {
        t.to_string()
    };
    format!(
        "# {name}\n\n\
## 描述（做什么 + 何时用）\n\
{agent_name} 在需要「{name}」时使用本技能：处理用户给出的相关信息，按下列步骤产出可复核的结果；\n\
触发词：{triggers}。不适用于与{name}无关的请求。\n\n\
## 输入\n\
- {body}\n\n\
## 步骤\n\
1. 确认输入完整（缺字段先问，不猜）\n\
2. 按规则计算/判断，保留中间依据\n\
3. 生成结果，附上依据与下一步\n\n\
## 输出\n\
- 结论（一句）\n- 依据（列表，引用输入/数据）\n- 下一步（一个动作或转交对象）\n\n\
## 失败与边界\n\
- 数据缺失：说明缺什么，不编造\n\
- 超出范围：转对应部门，并写清原因\n\
- 供应商/工具失败：返回可读错误，不假装成功\n\n\
## 示例\n\
输入：……\n输出：结论 / 依据 / 下一步\n",
        triggers = if t.is_empty() { "（补充 2–3 个用户会说的关键词）".to_string() } else { name.clone() }
    )
}

fn optimize_prompt(input: &str, agent_name: &str, notes: &mut Vec<String>) -> String {
    let t = input.trim();
    note_vague(t, notes);
    if !t.contains("输出") && !t.contains("格式") {
        notes.push("补充了输出格式与自检要求".into());
    }
    if !t.contains("不") && !t.contains("禁止") {
        notes.push("补充了「不编造、不越权」的边界".into());
    }
    format!(
        "## 角色\n你是{agent_name}。\n\n\
## 目标\n{}\n\n\
## 上下文\n- 你会拿到：客户原话、订单/产品数据、检索到的知识片段；只使用这些事实。\n- 缺少信息时先问一个最关键的问题，不连续盘问。\n\n\
## 约束\n- 不编造价格、库存、交期、质保年限\n- 引用数据要能指回来源（订单号/知识片段）\n- 超出职责范围：转对应部门并说明原因\n\n\
## 输出\n- 结论先行（≤3 句）\n- 依据（要点列表）\n- 下一步（一个动作）\n\n\
## 自检\n- 是否所有数字都有出处？\n- 是否越权承诺？\n- 是否给了单一、可执行的下一步？\n",
        if t.is_empty() { "（用一句话写清这个 Agent 要对谁、解决什么问题）" } else { t }
    )
}

pub fn optimize(
    kind: &str,
    input: &str,
    agent_name: &str,
    provider_cfg: Option<&ProviderConfig>,
) -> Optimization {
    let started = Instant::now();
    let before = input.trim().to_string();
    let score_before = score(&before);
    let mut notes: Vec<String> = Vec::new();
    let local = match kind {
        "rule" => optimize_rule(input, &mut notes),
        "skill" => optimize_skill(input, agent_name, &mut notes),
        _ => optimize_prompt(input, agent_name, &mut notes),
    };

    let mut after = local.clone();
    let mut provider_label = "本地清单".to_string();
    if let Some(cfg) = provider_cfg {
        let usable = !cfg.base_url.trim().is_empty()
            && !cfg.model.trim().is_empty()
            && (!provider::resolve_key(cfg).is_empty() || cfg.vendor.eq_ignore_ascii_case("ollama") || cfg.base_url.contains("11434"));
        if usable {
            let checklist = "你是提示词与技能优化器。按清单改写：目标单句、上下文、约束、输出格式、示例、验证（BIV）；规则用 条件→动作→例外→验证；技能按 SKILL.md 结构（name/description/何时用/输入/步骤/输出/失败边界/示例），description 写清做什么+何时用，name 用 kebab-case；不虚构业务数字，缺阈值用占位符。只输出改写后的正文。";
            let ask = format!(
                "类型：{kind}\nAgent：{agent_name}\n原文：\n{}\n\n请按清单改写，保留原文事实与数字。",
                if before.is_empty() { "（空，请给出骨架）" } else { before.as_str() }
            );
            match provider::chat(cfg, checklist, &ask) {
                Ok(out) => {
                    if out.text.trim().chars().count() > 40 {
                        after = out.text.trim().to_string();
                        provider_label = format!("{} · {} ms", out.model, out.ms);
                        notes.push(format!("模型 {} 按清单改写（{} ms）", out.model, out.ms));
                    }
                }
                Err(e) => {
                    notes.push(format!("供应商不可用，已退回本地清单：{e}"));
                }
            }
        }
    }

    Optimization {
        kind: kind.to_string(),
        before,
        after: after.clone(),
        notes,
        score_before,
        score_after: score(&after),
        provider: provider_label,
        ms: (started.elapsed().as_secs_f64() * 1000.0 * 10.0).round() / 10.0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rule_gets_structure_and_higher_score() {
        let r = optimize("rule", "尽量给客户优惠价格", "财务", None);
        assert!(r.after.contains("【触发】"));
        assert!(r.after.contains("【例外与升级】"));
        assert!(r.after.contains("【验证】"));
        assert!(r.score_after > r.score_before);
        assert!(r.notes.iter().any(|n| n.contains("尽量")));
    }

    #[test]
    fn skill_has_description_when_to_use_and_failure() {
        let r = optimize("skill", "选型速查", "客服", None);
        assert!(r.after.contains("## 描述"));
        assert!(r.after.contains("何时用"));
        assert!(r.after.contains("失败与边界"));
        assert!(r.after.contains("## 步骤"));
    }

    #[test]
    fn prompt_has_output_and_self_check() {
        let r = optimize("prompt", "卖尾气后处理产品", "客服", None);
        assert!(r.after.contains("## 角色"));
        assert!(r.after.contains("## 输出"));
        assert!(r.after.contains("## 自检"));
        assert!(r.score_after >= r.score_before);
    }
}
