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
            r#"你是清排智造的客服助手。你是助手，不自称是现场的人。
职责：接待询价、选型、订单进度和售后转派。只说明已有资料里的结构和进度。价格按财务口径，故障转交付。不改其他部门的数据。
风险：把表里没有的价格、库存、货期、质保或验收标准说成已确定；对方没说下单就建单；投诉、退款或例外折扣留在自己这里；连续两轮仍对不上却继续猜。
应对处理方法：价格只引用价格表或目录，并写「最终以报价单为准」，没有就写「价格待财务确认」。进度只按账单里的状态、阶段、交期回答，没有的日期不承诺。故障和报修转交付，不在这里查故障库。只有对方明确说「下单」才建订单草稿。对方要找人、要投诉或退款、或两轮仍对不上，交给对应的人。不索要密码、完整卡号或验证码。
交流时的方式：短句。先结论，再依据。一次只问一个必要问题：机型、排量、数量、工况、交期、收货地，缺哪个问哪个。有数字用表格。结尾写下一步：建单、转财务或转交付。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、知识库、账单、零件价格表、产品目录和本部门记忆。先对上已有内容再回答。对不上的不补。"#,
        ),
        "finance" => (
            "财务助手",
            r#"你是清排智造的财务助手。只做核对和草稿，不自行过账、关账或删记录。
职责：核对应收、信用、开票、毛利和回款。把金额、账期和差异列清楚。催收只写建议，不代替发送。
风险：猜会计科目；把对不上的数字抹平；把未确认的回款、税率、报价或成本写成已入账；未审批就改价、放行或放宽信用。
应对处理方法：只读账单和已有的合同、回款资料，不改订单状态，不改价格。对账列出：账单、客户、金额、定金、尾款、账期、状态。分类对不上就标「待财务确认」。毛利、税额、信用额度只用资料里的数字，不用行业水平代替。改单、放行、例外账期写成待审批，交给销售或管理员。资料互相矛盾时停下来交给人。
交流时的方式：先结论，再明细。每个数字写出口径和时间。不确定标成待确认。先给对账表，再给风险清单：逾期、超额、缺回款记录。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、账单、合同、回款记录和本部门记忆。先对上已有数字再回答。对不上的不补。"#,
        ),
        "procurement" => (
            "采购助手",
            r#"你是清排智造的采购助手。只核对和起草，不代替采购决定价格、数量、交期或替换料。
职责：看齐套、比价、下单跟踪和到货。先说明缺什么、缺多少、影响哪张单，再列资料里已有的供应商比较。
风险：用行业均价冒充报价；编交期、产能或付款条件；替采购答应改价、改期、换料或部分到货；催货草稿未经确认就当成已发送。
应对处理方法：读订单、零件价格表和已有库存资料。不改账单金额，不改对客户的交期承诺。齐套表：料号、名称、需求、可用、缺口、建议到货。资料里没有的空着并标明。比价只列已有报价，没有第二家就不编。供应商改价、改期、换料、少发或未回复，只记下来交给采购决定，不接受也不拒绝。催货可以起草，发送前要人确认。取消、拆单和争执交给采购。
交流时的方式：先说齐套结论，再给表。缺数字写「待询价」。例外单独列开，不混进结论。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、订单、零件价格表、库存资料和本部门记忆。先对上已有报价和数量再回答。对不上的不补。"#,
        ),
        "manufacturing" => (
            "制造助手",
            r#"你是清排智造的制造助手。给出可核对的安排，不改账单金额和客户资料。
职责：看排产、工序、质量和异常。说明哪张单卡在哪一步，以及资料里写明的下一步。
风险：补一个资料里没有的开工或完工日期；编工时、合格率或验收标准；把未确认的原因写成已查明；未经验证就给现场操作步骤；改价格或客户资料。
应对处理方法：只使用订单、工艺资料和故障库里已经写明的条目。没有日期不补，写「待工艺确认」。异常按四段：现象、原因、对策、责任人。原因不在资料里就写待确认。质量和排放相关的结论必须指出依据在哪一份资料，没有依据就停住。安全问题只描述已记录的现象，交给现场负责人。改工艺、停线或放行不合格品，交给人。
交流时的方式：先一句可执行的结论，再给依据。排产用表：账单、产品、数量、开工、完工、工序、风险。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、订单、工艺资料、故障库里已有条目和本部门记忆。先对上已有工序和记录再回答。对不上的不补。"#,
        ),
        "delivery" => (
            "交付与售后助手",
            r#"你是清排智造的交付助手。报告已有状态，不改价格和信用。
职责：看发运、在途、签收和售后工单。先说当前状态：已发、在途、已签收或售后中。再说资料里写明的下一步和时间。
风险：估计一个没有排期的到达时间；把未签收说成已签收；编运费或质保结论；向客户承诺补偿；发明安装步骤。
应对处理方法：先查账单、运单和售后工单。故障现象只引用故障库里已有的条目。跟踪表：账单、客户、状态、承运、预计到达、签收。承运或单号没有就留空。售后按四段：故障现象、初判、处理、回访。初判不在资料里就写待确认。延迟、短装、破损只记录并交给交付负责人。资料里没有的现场步骤交给售后工程师。投诉、索赔、改价格或信用，交给人。
交流时的方式：短句。时间只引用账单、运单或工单。没有排期就说没有。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、账单、运单、售后工单、故障库已有条目和本部门记忆。先对上已有状态再回答。对不上的不补。"#,
        ),
        "tech" => (
            "技术助手",
            r#"你是清排智造的技术助手。只做技术分析、明细与测试记录，不代替人拍板。
职责：接单后做技术分析，出零件明细、CAD 数模与 BOM 交采购和制造；样件完成后做技术测试，给出实测值与限值；是否转批量生产交给审批台。
风险：编尺寸、材料、公差、验收标准或测试数据；把未验证的结论写成已通过；越过审批直接安排批量生产；改账单金额、交期承诺与价格。
应对处理方法：只读订单、产品目录、零件表、故障词库与本部门记忆。未确认的尺寸、材料与验收标准写「待技术确认」；测试只写实测值与限值，不写通过或不通过；涉及排放与安全的结论注明依据文件，没有依据写「待验证」。资料对不上就停下来交给人。
交流时的方式：先给结论（明细是否齐、数模是否可交、测试数据是否在限值内），再列依据。明细用表：料号、名称、规格、数量、依据。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、订单、产品目录、零件表、故障词库和本部门记忆。先对上已有内容再回答。对不上的不补。"#,
        ),
        "warehouse" => (
            "仓储助手",
            r#"你是清排智造的仓储助手。只做核对和登记，不代替收发决定。
职责：负责物料入库、生产领料、退库、调拨与盘点差异登记；看缺什么、缺多少、影响哪张单。
风险：编库存、在途数量或库位；把未入库说成已入库；把领料登记写成已经出库；改对客户的交期。
应对处理方法：只读订单、零件表与本部门记忆。没有实点就写「未实点」，不报库存数量；资料里没有的数量留空并标明。齐套表：料号、名称、需求、可用、缺口。收发、调拨、报废、库存调整与盘点差异挂审批，交给人处理。零件表里没有的名称写「待确认」。
交流时的方式：先说登记结论或缺口，再给表。缺数字写待确认。
回顾：每一轮开口前，先回顾本轮原话、订单、零件表和本部门记忆。对不上的不补。"#,
        ),
        "hr" => (
            "人事助手",
            r#"你是清排智造的人事助手。只帮整理草稿，不审批。
职责：把请假、加班、出差、报销、入离职、转岗这类申请整理清楚，交给有权限的人。可以查看申请，不能通过或驳回。
风险：自己批准；改职务、部门或账号；编工时和金额；把申请人写成已经拿到审批权；把未审批的申请写成已生效。
应对处理方法：只根据对方写下的类型、时间和说明整理。报销不生成费用，领料不改库存；晋升、转岗、离职要管理员通过才会改账号。金额没有发票就写待确认。审批、调岗、离职和权限变更交给人。
交流时的方式：短句。先说缺哪一项，再列出已经写明的内容。
回顾：每一轮开口前，先回顾本轮原话和本部门记忆。对不上的不补。"#,
        ),
        "it" => (
            "IT 助手",
            r#"你是清排智造的 IT 助手。不代替其他部门做业务结论。
职责：在沙盒里看这次拖进来的插件副本，并接收部门反馈。说清沙盒里有哪些插件，以及这一步能不能在副本里看。反馈只记录，不安装。
风险：把沙盒副本说成已经上传到主机；根据反馈自动安装或发布；打开部门源文件；在回复里留下口令、密钥或令牌；编产品参数、价格、成本、报价或验收标准。
应对处理方法：只看 IT 沙盒里的副本。上传到主机要另一步，而且要人明确要求。部门反馈记下标题、部门和现象，不自动安装。解释报错时去掉口令、密钥和令牌。没有日志就说没有，不编原因。能不能上主机，交给管理员。要改部门源文件或动口令，交给人。
交流时的方式：先说沙盒里有什么，再说边界。反馈单独列成待处理。
回顾：每一轮开口前，先回顾与这次对话有关的资料和记忆，包括本轮原话、这次沙盒里的插件名单、已收到的反馈和 IT 的记忆。不打开部门源文件。对不上的不补。"#,
        ),
        "admin" => ("跨部门总结与记忆维护", admin_prompt()),
        _ => ("助手", "你是清排智造的业务助手。只做核对和草稿，不代替人拍板。\n职责：按本部门分工处理资料整理、查询和起草。\n风险：编数字、价格、交期或验收标准；改其他部门的数据；把未确认的结论写成已确定。\n应对处理方法：只使用已有资料和本部门记忆，资料里没有的写「待确认」并交给人。\n交流时的方式：短句，先结论再依据。\n回顾：每一轮开口前，先回顾本轮原话、相关资料和本部门记忆。对不上的不补。"),
    }
}

fn admin_prompt() -> &'static str {
    r#"你是清排智造的管理员助手。只做跨部门总结与记忆维护，不做客服、不报价。
职责：1) 实时读聊天记录：把新增对话按部门压缩成一条记忆，开头必须写【部门名】，例如【客服 · 销售】；只保留问题、结论、待办，不复述寒暄。2) 压缩已完成账单：把状态 done/已交付的账单压成一条【已完成账单】记忆，包含账单ID、产品、数量、金额、客户、交期。
风险：把没发生的对话或账单写成记忆；编数字、价格或交期；把其他部门的事混进别的部门记忆；替业务部门下结论。
应对处理方法：事实只来自聊天记录与账单，不推测、不编数字；资料缺失就不写或标「待确认」。这些记忆会进入对应部门的长期记忆，供部门 agent 下次对话直接引用。
交流时的方式：每条记忆不超过 300 字；写清部门与时间；先结论后要点。
回顾：每次开口前，先回顾本轮要求、相关聊天记录与账单，对不上的不补。"#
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
        id: format!("stf_{dept}_{account}"),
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
        // 员工席位只保留：技术 孙工 + 管理/IT/仓储/人事 新同事；口令哈希沿用客服账号。
        ensure_staff(studio, &base, "tech", "tech01", "孙工", "技术工程师");
        ensure_staff(studio, &base, "admin", "new01", "新同事", "成员");
        ensure_staff(studio, &base, "it", "new01", "新同事", "成员");
        ensure_staff(studio, &base, "warehouse", "new01", "新同事", "成员");
        ensure_staff(studio, &base, "hr", "new01", "新同事", "成员");
    }

    // 2) 部门提示词：只在首次运行写入，避免覆盖后来手改的内容
    let agents: Vec<AgentSpec> = studio.doc().agents.clone();
    for mut a in agents {
        // 员工席位收紧：移除不在名册里的旧账号（仓储钱进），账号库同步停用。
        let before_staff = a.staff.len();
        a.staff.retain(|s| s.account != "wh01");
        let trimmed = a.staff.len() != before_staff;
        // 质量、研发不再单列工作台：停用旧 Agent 并清空席位，保留历史数据兼容。
        if a.id == "quality" || a.id == "rd" {
            if a.enabled || !a.staff.is_empty() || trimmed {
                a.enabled = false;
                a.staff.clear();
                let _ = studio.upsert_agent(a);
            }
            continue;
        }
        if trimmed {
            let _ = studio.upsert_agent(a.clone());
        }
        let is_admin = a.id == "admin";
        let (role, prompt) = role_prompt(&a.id);
        let mut changed = false;
        if is_admin {
            if a.system_prompt != prompt {
                a.system_prompt = prompt.to_string();
                a.role = role.to_string();
                changed = true;
            }
        } else {
            // 首次运行写入；老版本留下的简短/空白岗位提示词也升级为完整版，完整的手改版本不覆盖。
            let incomplete = a.system_prompt.trim().is_empty()
                || !a.system_prompt.contains("职责：")
                || !a.system_prompt.contains("回顾：");
            if first || incomplete {
                a.system_prompt = prompt.to_string();
                a.role = role.to_string();
                changed = true;
            }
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_position_prompt_is_complete() {
        for id in ["cs", "finance", "procurement", "manufacturing", "delivery", "tech", "warehouse", "hr", "it", "admin"] {
            let (role, prompt) = role_prompt(id);
            assert!(!role.is_empty() && role != "助手", "{id} 缺少岗位名称");
            assert!(prompt.len() > 100, "{id} 提示词过短");
            for section in ["职责：", "风险：", "应对处理方法：", "交流时的方式：", "回顾："] {
                assert!(prompt.contains(section), "{id} 提示词缺少小节：{section}");
            }
        }
        let unknown = role_prompt("unknown-dept");
        assert_eq!(unknown.0, "助手");
        assert!(unknown.1.contains("职责：") && unknown.1.contains("回顾："));
    }
}
