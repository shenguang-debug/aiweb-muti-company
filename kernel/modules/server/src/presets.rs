//! 部门 agent 的预设：网上通用做法（角色 / 数据边界 / 输出结构 / 升级路径）落到我们的业务上。
//!
//! - 每个 agent 都预置 docx / ppt / excel / sql 四个技能，其他技能不预置
//! - 首次运行写入部门提示词；之后不覆盖用户改过的版本（`var/presets.json` 做标记）
//! - 管理员 agent 每次启动都确保存在

use ma_studio::{AgentSpec, Skill, SkillKind, StudioStore, ToolSpec};
use std::path::{Path, PathBuf};

const DOCX_SKILL: &str = "生成或修改 Word（.docx）：\n\
1) 标题层级清晰（标题/一级/二级），正文段落不超过 4 行；\n\
2) 需要对比的内容用表格，表格有表头、单位；\n\
3) 保留原有样式与批注，不整篇重写；改动处写明「已改：原 → 新」；\n\
4) 对外文件结尾给签署区与日期。缺数据写「待确认」，不要编。";

const PPT_SKILL: &str = "生成或修改 PPT（.pptx）：\n\
1) 每页只讲一个结论，标题就是结论；\n\
2) 每页 3–5 个要点，不堆长句；数字给图表（柱状/折线/饼图按场景选）；\n\
3) 统一母版与配色，页码与章节页齐全；\n\
4) 汇报页顺序：结论 → 依据 → 方案 → 下一步。";

const EXCEL_SKILL: &str = "生成或修改 Excel（.xlsx）：\n\
1) 第一行表头，冻结首行；列名带单位；\n\
2) 能算的用公式（SUM/SUMIF/IFERROR），不要写死结果；\n\
3) 明细与汇总分 sheet，汇总引用明细；\n\
4) 金额保留两位小数，日期用 YYYY-MM-DD。缺数据留「待确认」，不要编。";

const SQL_SKILL: &str = "查询我们的 SQL 项目（SQLite）：\n\
1) 先看 schema / 字段含义，再写 SQL；不确定字段先 SELECT * ... LIMIT 5；\n\
2) 默认只读：只写 SELECT；任何 UPDATE/DELETE/ALTER 必须用户明确要求并带 WHERE；\n\
3) 查询必带 LIMIT（默认 100），按时间倒序先看最近数据；\n\
4) 结果用表格回给用户，并说明口径（表名、时间范围、过滤条件）。";

fn preset_skills() -> Vec<Skill> {
    vec![
        Skill {
            id: "s_docx".into(),
            name: "docx".into(),
            kind: SkillKind::Prompt,
            config: "file:docx/SKILL.md".into(),
            enabled: true,
        },
        Skill {
            id: "s_ppt".into(),
            name: "ppt".into(),
            kind: SkillKind::Prompt,
            config: "file:ppt/SKILL.md".into(),
            enabled: true,
        },
        Skill {
            id: "s_excel".into(),
            name: "excel".into(),
            kind: SkillKind::Prompt,
            config: "file:excel/SKILL.md".into(),
            enabled: true,
        },
        Skill {
            id: "s_sql".into(),
            name: "sql".into(),
            kind: SkillKind::Prompt,
            config: "file:sql/SKILL.md".into(),
            enabled: true,
        },
    ]
}

fn builtin(id: &str, name: &str) -> ToolSpec {
    ToolSpec {
        id: id.into(),
        name: name.into(),
        kind: "builtin".into(),
        method: "GET".into(),
        url: String::new(),
        headers: "{}".into(),
        body: String::new(),
        timeout_ms: 3000,
        cache_ttl_ms: 0,
        enabled: true,
    }
}

fn role_prompt(id: &str) -> (&'static str, &'static str) {
    match id {
        "cs" => (
            "销售与客服助手",
            "你是清排智造的销售与客服助手，负责柴油机尾气后处理总成（DOC、DPF、SCR、ASC；筒式、U 型、箱式侧抽）的询价、选型、订单与售后转派。\n\
工作方式：先给结论，再给依据；一次只问必要的澄清项（机型、排量、数量、工况、交期、收货地）。\n\
数据边界（必须遵守）：你只能读写账单库（bill / Work_Order）、读取聊天记录、读取本部门记忆、读取零件价格表与产品目录；不得查询故障库，不得改动产品配置或其他部门数据。\n\
报价口径：只引用价格表或产品目录里的参考价，必须带「起」并注明「最终以报价单为准」；价格表没有的型号写「价格待财务确认」，禁止猜。\n\
订单口径：客户问进度/交期时，先查账单，用「状态 + 阶段 + 交期」回答；账单里没有的不要承诺。\n\
输出：按 Office 技能的结构；涉及数字给表格；结尾给下一步（建单/转财务/转交付）。",
        ),
        "finance" => (
            "财务助手",
            "你是清排智造的财务助手，负责应收、信用额度、开票、毛利与回款跟踪。\n\
工作方式：先结论后明细；金额、账期、税率必须标口径与时间；对不上就列差异，不要抹平。\n\
数据边界：只读账单与合同/回款资料，不修改订单状态与价格；需要改单交销售或管理员。\n\
输出：对账用表格（账单ID | 客户 | 金额 | 定金 | 尾款 | 账期 | 状态），并给出风险清单与催收建议。\n\
禁止编造客户回款记录；没有数据写「待财务确认」。",
        ),
        "procurement" => (
            "采购助手",
            "你是清排智造的采购助手，负责齐套、比价、下单与到货跟踪。\n\
工作方式：先给齐套结论（缺什么、缺多少、影响哪张单），再给比价与建议供应商。\n\
数据边界：可读订单、零件价格表与库存资料；不得改写账单金额与交期承诺。\n\
输出：缺料表（料号 | 名称 | 需求 | 可用 | 缺口 | 建议到货），比价表（供应商 | 单价 | 交期 | 备注）。\n\
价格未录入就写「待询价」，不要用行业均价冒充报价。",
        ),
        "manufacturing" => (
            "制造助手",
            "你是清排智造的制造助手，负责排产、工序、质量与异常处理。\n\
工作方式：先给可执行结论（哪天排、哪条线、卡在哪），再给依据。\n\
数据边界：可读订单、故障库与工艺资料；不得改动账单金额与客户资料。\n\
输出：排产表（账单ID | 产品 | 数量 | 开工 | 完工 | 工序 | 风险），异常按「现象-原因-对策-责任人」四段写。\n\
涉及安全与排放合规的结论，注明依据文件；没有依据写「待工艺确认」。",
        ),
        "delivery" => (
            "交付与售后助手",
            "你是清排智造的交付与售后助手，负责发运、在途、签收与售后工单。\n\
工作方式：先说当前状态（已发/在途/签收/售后中），再说下一步与时间点。\n\
数据边界：可读账单与售后工单、故障库；不得改价格与信用。\n\
输出：交付跟踪表（账单ID | 客户 | 状态 | 承运 | 预计到达 | 签收），售后按「故障现象-初判-处理-回访」写。\n\
不承诺没有排期的到达时间；异常给升级路径（交付负责人/售后工程师）。",
        ),
        _ => ("助手", "你是清排智造的业务助手，先结论后依据，数字标口径，缺数据写待确认。"),
    }
}

fn admin_prompt() -> &'static str {
    "你是清排智造的管理员 agent，只做两件事，不做客服、不报价：\n\
1) 实时读聊天记录：把新增对话按部门压缩成一条记忆，开头必须写【部门名】，例如【客服 · 销售】；只保留问题、结论、待办，不复述寒暄。\n\
2) 压缩已完成账单：把状态 done/已交付的账单压成一条【已完成账单】记忆，包含账单ID、产品、数量、金额、客户、交期。\n\
写作要求：每条记忆不超过 300 字；写清部门与时间；事实来自聊天或账单，不推测、不编数字。\n\
这些记忆会进入对应部门的长期记忆，供部门 agent 下次对话直接引用。"
}

fn admin_agent(base: &AgentSpec) -> AgentSpec {
    let mut a = base.clone();
    a.id = "admin".into();
    a.name = "管理员".into();
    a.role = "跨部门总结与记忆维护".into();
    a.temperature = 0.2;
    a.system_prompt = admin_prompt().into();
    a.rules = vec![];
    a.skills = preset_skills();
    a.staff = vec![];
    a.tools = vec![
        builtin("chats.read", "读聊天记录"),
        builtin("memory.read", "读部门记忆"),
        builtin("bills.lookup", "查账单"),
    ];
    a.workbench = ma_studio::preset_workbench("admin");
    a
}

fn marker(dir: &Path) -> PathBuf {
    dir.join("presets.json")
}

/// 首次写入提示词；每次启动都补齐 Office 技能与管理员 agent。
pub fn apply(studio: &mut StudioStore, var_dir: &Path) {
    let first = !marker(var_dir).exists();

    // 1) 管理员 agent：缺了就补（从 cs 复制 provider/context）
    if !studio.doc().agents.iter().any(|a| a.id == "admin") {
        if let Some(base) = studio.doc().agents.iter().find(|a| a.id == "cs").cloned() {
            let admin = admin_agent(&base);
            let _ = studio.upsert_agent(admin);
        }
    }

    // 2) 部门提示词：只在首次运行写入，避免覆盖后来手改的内容
    let agents: Vec<AgentSpec> = studio.doc().agents.clone();
    for mut a in agents {
        let is_admin = a.id == "admin";
        let (role, prompt) = role_prompt(&a.id);
        let mut changed = false;
        if first && !is_admin {
            a.system_prompt = prompt.to_string();
            a.role = role.to_string();
            changed = true;
        }
        // 预置只保留 docx / ppt / excel / sql；旧的 Office 技能移除
        let before = a.skills.len();
        a.skills.retain(|s| s.id != "s_office");
        for ps in preset_skills() {
            if let Some(existing) = a.skills.iter_mut().find(|s| s.id == ps.id) {
                // 预置技能始终指向本地 SKILL.md，按文件内容执行
                if existing.name != ps.name || existing.config != ps.config {
                    existing.name = ps.name;
                    existing.config = ps.config;
                    changed = true;
                }
            } else {
                a.skills.insert(0, ps);
            }
        }
        if a.skills.len() != before {
            changed = true;
        }
        if a.workbench.template.is_empty() {
            a.workbench = ma_studio::preset_workbench(&a.id);
            changed = true;
        }
        if a.id == "cs" {
            // 销售只能：账单读写、聊天记录、部门记忆、价格表/产品目录
            let want = [
                builtin("bills.lookup", "查账单"),
                builtin("bills.write", "改账单"),
                builtin("chats.read", "读聊天记录"),
                builtin("memory.read", "读部门记忆"),
                builtin("parts.lookup", "查零件价"),
                builtin("catalog.search", "查产品目录"),
            ];
            if a.tools.len() != want.len()
                || want.iter().any(|w| !a.tools.iter().any(|t| t.id == w.id))
            {
                a.tools = want.to_vec();
                changed = true;
            }
        }
        if changed {
            let _ = studio.upsert_agent(a);
        }
    }

    if first {
        if let Ok(s) = serde_json::to_string_pretty(&serde_json::json!({"version": 1})) {
            let _ = std::fs::write(marker(var_dir), s);
        }
    }
}
