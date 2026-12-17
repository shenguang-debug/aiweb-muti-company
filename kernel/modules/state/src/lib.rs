//! 状态内核（module: state）
//!
//! 一份 `AppState`（订单 / 审批 / 事件 / 消息 / 门户会话 / 流程 / 权限档位）的读写，
//! 以及网页版 store.ts 里那套「推进、审批、建单、统计」的等价实现。
//! 数据本身来自网页工程导出的 seed.json，保证两端演示数据同源。

pub mod ops;
pub mod seed;
pub mod stats;

use ma_model::{now_ms, AppState, Session, SessionRole};
use std::path::{Path, PathBuf};

pub use stats::StatusCounts;

/// 内核状态容器：内存里一份 `AppState`，可选落盘（`--state` 指定文件）。
pub struct Store {
    state: AppState,
    path: Option<PathBuf>,
}

impl Store {
    pub fn seeded() -> Store {
        Store {
            state: seed::fresh(),
            path: None,
        }
    }

    /// 有存档就加载，没有就用种子并立刻写一份。
    pub fn open(path: impl Into<PathBuf>) -> Result<Store, String> {
        let path = path.into();
        let state = if path.exists() {
            let raw = std::fs::read_to_string(&path)
                .map_err(|e| format!("读取状态文件 {} 失败：{e}", path.display()))?;
            let mut state = serde_json::from_str::<AppState>(&raw)
                .map_err(|e| format!("状态文件 {} 不是合法的 AppState：{e}", path.display()))?;
            upgrade_flow(&mut state);
            ops::reconcile_statuses(&mut state);
            state
        } else {
            seed::fresh()
        };
        let store = Store {
            state,
            path: Some(path),
        };
        store.save()?;
        Ok(store)
    }

    pub fn with_state(mut state: AppState) -> Store {
        upgrade_flow(&mut state);
        ops::reconcile_statuses(&mut state);
        Store { state, path: None }
    }

    pub fn state(&self) -> &AppState {
        &self.state
    }

    pub fn state_mut(&mut self) -> &mut AppState {
        &mut self.state
    }

    pub fn reset(&mut self) {
        self.state = seed::fresh();
    }

    pub fn save(&self) -> Result<(), String> {
        let Some(path) = &self.path else {
            return Ok(());
        };
        if let Some(dir) = path.parent() {
            if !dir.as_os_str().is_empty() {
                std::fs::create_dir_all(dir)
                    .map_err(|e| format!("创建目录 {} 失败：{e}", dir.display()))?;
            }
        }
        let json = serde_json::to_string_pretty(&self.state)
            .map_err(|e| format!("序列化状态失败：{e}"))?;
        std::fs::write(path, json).map_err(|e| format!("写入 {} 失败：{e}", path.display()))
    }

    /// 变更后调用：有路径则落盘，没有就只留在内存。
    pub fn persist(&self) -> Result<(), String> {
        self.save()
    }

    pub fn path(&self) -> Option<&Path> {
        self.path.as_deref()
    }
}

/// 旧版六环默认流程升级为新的九环流程；旧默认状态口径也同步到「待支付 → 制造中 → 待交付」。
/// 只替换仍是默认 id 序列的流程；订单环节 id 不变，只重算进度。
fn upgrade_flow(state: &mut AppState) {
    use ma_model::OrderStatus::*;
    const LEGACY: [&str; 6] = ["intake", "finance", "procurement", "trial", "mass", "ship"];
    const DEFAULT_IDS: [&str; 9] = [
        "intake",
        "tech",
        "procurement",
        "finance",
        "warehouse",
        "trial",
        "test",
        "mass",
        "ship",
    ];
    const OLD_DEFAULT_STATUSES: [ma_model::OrderStatus; 9] = [
        Unpaid, Unpaid, Making, Making, Making, Making, Making, Ready, Done,
    ];
    let is_legacy = state.flow.len() == LEGACY.len()
        && state.flow.iter().zip(LEGACY).all(|(s, id)| s.id == id);
    if is_legacy {
        state.flow = ma_model::default_flow().to_vec();
        for order in state.orders.iter_mut() {
            if ma_flow::index(&state.flow, &order.stage_id).is_some() {
                order.progress = ma_flow::progress(&state.flow, &order.stage_id);
            }
        }
        return;
    }
    let is_old_default = state.flow.len() == DEFAULT_IDS.len()
        && state.flow.iter().zip(DEFAULT_IDS).all(|(s, id)| s.id == id)
        && state
            .flow
            .iter()
            .zip(OLD_DEFAULT_STATUSES)
            .all(|(s, st)| s.status == st);
    if is_old_default {
        state.flow = ma_model::default_flow().to_vec();
    }
}

/// 登录校验（演示账号，口令与网页一致）。
pub fn login(role: SessionRole, id: &str, password: &str) -> Option<Session> {
    let accounts = seed::accounts();
    match role {
        SessionRole::Employee => {
            let a = accounts.employee.iter().find(|x| x.id == id)?;
            if a.password != password {
                return None;
            }
            Some(Session {
                role,
                id: a.id.clone(),
                name: a.name.clone(),
                company: None,
                title: Some(a.title.clone()),
                contact: None,
                phone: None,
                at: now_ms(),
            })
        }
        SessionRole::Customer => {
            let c = accounts.customer.iter().find(|x| x.id == id)?;
            if c.password != password {
                return None;
            }
            Some(Session {
                role,
                id: c.id.clone(),
                name: c.name.clone(),
                company: Some(c.company.clone()),
                title: None,
                contact: Some(c.contact.clone()),
                phone: Some(c.phone.clone()),
                at: now_ms(),
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ma_model::SessionRole;

    #[test]
    fn seed_has_the_demo_data() {
        let s = seed::fresh();
        assert_eq!(s.v, 4);
        assert_eq!(s.orders.len(), 8);
        assert_eq!(s.approvals.len(), 5);
        assert_eq!(s.events.len(), 10);
        assert_eq!(s.flow.len(), 9);
        assert!(s.flow.iter().any(|f| f.id == "tech" && f.owner == "tech"));
        assert_eq!(s.messages.len(), 5);
        assert_eq!(s.orders[0].id, "P20261126102000");
        assert_eq!(s.policy.credit, ma_model::PermissionMode::Ask);
    }

    #[test]
    fn login_checks_password_and_role() {
        let emp = login(SessionRole::Employee, "emp01", "123456").expect("演示员工可登录");
        assert_eq!(emp.name, "林川");
        assert_eq!(emp.title.as_deref(), Some("交付经理 · 管理员"));
        let cust = login(SessionRole::Customer, "cust03", "123456").expect("演示客户可登录");
        assert_eq!(cust.company.as_deref(), Some("鲁南农机合作社"));
        assert!(login(SessionRole::Customer, "cust03", "wrong").is_none());
        assert!(login(SessionRole::Customer, "emp01", "123456").is_none());
    }

    #[test]
    fn legacy_flow_upgrades_in_place() {
        let mut s = seed::fresh();
        s.flow = ["intake", "finance", "procurement", "trial", "mass", "ship"]
            .iter()
            .enumerate()
            .map(|(i, id)| ma_model::FlowStage {
                id: id.to_string(),
                name: id.to_string(),
                desc: String::new(),
                owner: vec!["cs", "finance", "procurement", "manufacturing", "manufacturing", "delivery"][i].to_string(),
                status: ma_model::OrderStatus::Unpaid,
                approval: false,
                topic: String::new(),
            })
            .collect();
        let store = Store::with_state(s);
        assert_eq!(store.state().flow.len(), 9);
        assert_eq!(store.state().flow[1].id, "tech");
        let first = &store.state().orders[0];
        assert_eq!(first.progress, ma_flow::progress(&store.state().flow, &first.stage_id));
    }

    #[test]
    fn store_round_trips_through_disk() {
        let dir = std::env::temp_dir().join(format!("ma-store-test-{}", std::process::id()));
        let file = dir.join("state.json");
        let _ = std::fs::remove_dir_all(&dir);
        let store = Store::open(&file).expect("第一次打开应写入种子");
        assert_eq!(store.state().orders.len(), 8);
        drop(store);
        let again = Store::open(&file).expect("第二次打开应读回");
        assert_eq!(again.state().orders.len(), 8);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
