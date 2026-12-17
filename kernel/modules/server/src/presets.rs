//! 部门 agent 的预设：助手，不代替人做决定。
//!
//! - 不再预置 docx / ppt / excel / sql。那四份只是提示词，并不生成文件。
//! - 每个部门只挂自己场景里已经实现的只读或草稿工具。
//! - 首次运行写入部门提示词；之后不覆盖用户改过的版本（`var/presets.json` 做标记）
//! - 管理员 agent 每次启动都确保存在

use ma_studio::{AgentSpec, StudioStore, ToolSpec};
use std::path::{Path, PathBuf};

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
报价口径：不要报目录价、参考价或任何带「起」的数字。价格、交期、质保和验收标准一律写「待财务确认」，禁止猜。\n\
订单口径：客户问进度/交期时，先查账单，用「状态 + 阶段 + 交期」回答；账单里没有的不要承诺。\n\
输出：涉及数字给表格；结尾给下一步（建单/转财务/转交付）。",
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
        "tech" => (
            "技术助手",
            "你是清排智造的技术助手，负责技术分析、零件明细、CAD 数模、BOM 与技术测试。\n\
工作方式：先给结论（明细是否齐、数模是否可交、测试数据是否在限值内），再列依据。\n\
数据边界：只读订单、产品目录、故障词库与本部门记忆；不得改动账单金额、交期承诺与价格。\n\
技术口径：未确认的尺寸、材料与验收标准写「待技术确认」；测试只写实测值与限值，不写通过或不通过。\n\
涉及排放与安全的结论注明依据文件；没有依据写「待验证」。\n\
流程：接单后交零件明细、数模与 BOM 给采购与制造；样件完成做技术测试；是否转批量生产由审批台决定。",
        ),
        "warehouse" => (
            "仓储助手",
            "你是清排智造的仓储助手，负责物料入库、生产领料、退库、调拨与盘点差异登记。\n\
工作方式：先给登记结论（物料、数量、去向、关联订单），再列缺项。\n\
数据边界：只读订单、零件表与本部门记忆；不得改写账单金额与交期承诺。\n\
仓储口径：没有实点就写未实点，不报库存数量；领料登记不是出库单，登记不等于库存已调整。\n\
报废、库存调整与盘点差异挂审批，由人处理；零件表里没有的名称写「待确认」。",
        ),
        "hr" => (
            "人事助手",
            "你是清排智造的人事助手。可以查看申请，不能通过或驳回。\n\
晋升、转岗、离职要管理员通过才会改账号。报销不生成费用，领料不改库存。\n\
申请人只是署名，不会因此拿到审批权。",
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
    a.skills = vec![];
    a.staff = vec![];
    a.tools = vec![
        builtin("chats.read", "读聊天记录"),
        builtin("memory.read", "读部门记忆"),
        builtin("bills.lookup", "查账单"),
    ];
    a.workbench = ma_studio::preset_workbench("admin");
    a
}

fn support_agent(base: &AgentSpec, id: &str, name: &str) -> AgentSpec {
    let (role, prompt) = role_prompt(id);
    let mut agent = base.clone();
    agent.id = id.into();
    agent.name = name.into();
    agent.role = role.into();
    agent.temperature = 0.2;
    agent.system_prompt = prompt.into();
    agent.rules = vec![];
    agent.skills = vec![];
    agent.staff = vec![];
    agent.tools = dept_tools(id).unwrap_or_default();
    agent.workbench = ma_studio::preset_workbench(id);
    agent
}

fn marker(dir: &Path) -> PathBuf {
    dir.join("presets.json")
}

/// 给部门补一个演示账号；口令盐与哈希沿用客服的首个账号（演示口令一致）。
fn ensure_staff(studio: &mut StudioStore, base: &AgentSpec, dept: &str, account: &str, name: &str, title: &str) {
    let Some(cred) = base.staff.iter().find(|s| s.enabled).or_else(|| base.staff.first()) else {
        return;
    };
    let Some(mut agent) = studio.doc().agents.iter().find(|a| a.id == dept).cloned() else {
        return;
    };
    if agent.staff.iter().any(|s| s.account == account) {
        return;
    }
    agent.staff.push(ma_studio::Staff {
        id: format!("stf_{account}"),
        name: name.into(),
        account: account.into(),
        phone: String::new(),
        title: title.into(),
        password_salt: cred.password_salt.clone(),
        password_hash: cred.password_hash.clone(),
        enabled: true,
    });
    let _ = studio.upsert_agent(agent);
}

fn filler_skill(id: &str, config: &str) -> bool {
    matches!(id, "s_docx" | "s_ppt" | "s_excel" | "s_sql" | "s_office")
        || config.starts_with("file:docx/")
        || config.starts_with("file:ppt/")
        || config.starts_with("file:excel/")
        || config.starts_with("file:sql/")
}

fn dept_tools(id: &str) -> Option<Vec<ToolSpec>> {
    let rows: &[(&str, &str)] = match id {
        "cs" => &[
            ("bills.lookup", "查账单"),
            ("bills.write", "改账单"),
            ("chats.read", "读聊天记录"),
            ("memory.read", "读部门记忆"),
            ("parts.lookup", "查零件价"),
            ("catalog.search", "查产品目录"),
        ],
        "finance" => &[
            ("bills.lookup", "查账单"),
            ("chats.read", "读聊天记录"),
            ("memory.read", "读部门记忆"),
        ],
        "procurement" => &[
            ("bills.lookup", "查账单"),
            ("parts.lookup", "查零件价"),
            ("catalog.search", "查产品目录"),
            ("memory.read", "读部门记忆"),
        ],
        "manufacturing" => &[
            ("bills.lookup", "查账单"),
            ("faults.lookup", "查故障"),
            ("memory.read", "读部门记忆"),
        ],
        "delivery" => &[
            ("bills.lookup", "查账单"),
            ("faults.lookup", "查故障"),
            ("chats.read", "读聊天记录"),
            ("memory.read", "读部门记忆"),
        ],
        "tech" => &[
            ("bills.lookup", "查账单"),
            ("catalog.search", "查产品目录"),
            ("faults.lookup", "查故障"),
            ("memory.read", "读部门记忆"),
        ],
        "warehouse" => &[
            ("bills.lookup", "查账单"),
            ("parts.lookup", "查零件价"),
            ("memory.read", "读部门记忆"),
        ],
        "hr" => &[
            ("chats.read", "读聊天记录"),
            ("memory.read", "读部门记忆"),
            ("clock", "当前时间"),
        ],
        "it" => &[("memory.read", "读部门记忆"), ("clock", "当前时间")],
        "admin" => &[
            ("chats.read", "读聊天记录"),
            ("memory.read", "读部门记忆"),
            ("bills.lookup", "查账单"),
        ],
        _ => return None,
    };
    Some(rows.iter().copied().map(|(id, name)| builtin(id, name)).collect())
}

/// 首次写入提示词；每次启动去掉空技能，并补齐部门工具。
pub fn apply(studio: &mut StudioStore, var_dir: &Path) {
    let first = !marker(var_dir).exists();

    // 1) 管理员 agent：缺了就补（从 cs 复制 provider/context）
    if let Some(base) = studio.doc().agents.iter().find(|a| a.id == "cs").cloned() {
        if !studio.doc().agents.iter().any(|a| a.id == "admin") {
            let _ = studio.upsert_agent(admin_agent(&base));
        }
        for (id, name) in [("tech", "技术"), ("warehouse", "仓储"), ("hr", "人事")] {
            if !studio.doc().agents.iter().any(|a| a.id == id) {
                let _ = studio.upsert_agent(support_agent(&base, id, name));
            }
        }
        // 技术与仓储的演示账号：口令哈希沿用客服账号，首次启动时同步进账号库。
        ensure_staff(studio, &base, "tech", "tech01", "孙工", "技术工程师");
        ensure_staff(studio, &base, "warehouse", "wh01", "钱进", "仓储专员");
    }

    // 2) 部门提示词：只在首次运行写入，避免覆盖后来手改的内容
    let agents: Vec<AgentSpec> = studio.doc().agents.clone();
    for mut a in agents {
        // 质量、研发不再单列工作台：停用旧 Agent，保留历史数据兼容。
        if a.id == "quality" || a.id == "rd" {
            if a.enabled {
                a.enabled = false;
                let _ = studio.upsert_agent(a);
            }
            continue;
        }
        let is_admin = a.id == "admin";
        let (role, prompt) = role_prompt(&a.id);
        let mut changed = false;
        if first && !is_admin {
            a.system_prompt = prompt.to_string();
            a.role = role.to_string();
            changed = true;
        }
        let before = a.skills.len();
        a.skills.retain(|s| !filler_skill(&s.id, &s.config));
        if a.skills.len() != before {
            changed = true;
        }
        if a.workbench.template.is_empty() {
            a.workbench = ma_studio::preset_workbench(&a.id);
            changed = true;
        }
        if let Some(want) = dept_tools(&a.id) {
            if a.tools.len() != want.len() || want.iter().any(|w| !a.tools.iter().any(|t| t.id == w.id)) {
                a.tools = want;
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
