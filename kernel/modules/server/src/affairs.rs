//! 人事和日常事务。先记成待处理，管理员通过之后才改职务、换部门或停用账号。
//! 报销金额、加班、补卡、领料、资质、用印和权限只保留申请原文。

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

pub const KINDS: [&str; 14] = [
    "promote", "transfer", "resign", "cert", "leave", "lieu", "overtime", "punch", "trip",
    "expense", "visit", "draw", "seal", "access",
];

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Affair {
    pub id: String,
    pub kind: String,
    pub status: String,
    pub staff_id: String,
    pub agent_id: String,
    pub agent_name: String,
    pub staff_name: String,
    pub account: String,
    pub title: String,
    pub next_title: String,
    pub next_agent_id: String,
    pub next_agent_name: String,
    pub start: String,
    pub end: String,
    pub place: String,
    pub item: String,
    pub amount: String,
    pub cover: String,
    pub note: String,
    pub filed_by: String,
    pub decided_by: String,
    pub decision_note: String,
    pub at: i64,
    pub decided_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Book {
    pub items: Vec<Affair>,
}

pub struct Draft<'a> {
    pub kind: &'a str,
    pub next_title: &'a str,
    pub next_agent_id: &'a str,
    pub same_agent: bool,
    pub start: &'a str,
    pub end: &'a str,
    pub place: &'a str,
    pub item: &'a str,
    pub amount: &'a str,
    pub note: &'a str,
}

pub fn check(draft: &Draft<'_>) -> Result<(), String> {
    if !KINDS.contains(&draft.kind) {
        return Err("这种事务还没有入口".into());
    }
    let title = draft.next_title.trim();
    let next_agent = draft.next_agent_id.trim();
    let start = draft.start.trim();
    let end = draft.end.trim();
    let place = draft.place.trim();
    let item = draft.item.trim();
    let amount = draft.amount.trim();
    let note = draft.note.trim();
    bound(title, 40, "职务")?;
    bound(place, 80, "地点")?;
    bound(item, 80, "事项")?;
    bound(amount, 40, "金额")?;
    bound(note, 400, "说明")?;
    if let (Some(a), Some(b)) = (iso_day(start), iso_day(end)) {
        if b < a {
            return Err("结束早于开始".into());
        }
    }
    match draft.kind {
        "promote" => {
            if title.is_empty() {
                return Err("晋升要写新职务。通过之前职务不变。".into());
            }
        }
        "transfer" => {
            if next_agent.is_empty() || draft.same_agent {
                return Err("调岗要选另一个部门。通过之前人不挪。".into());
            }
        }
        "leave" | "lieu" | "overtime" | "trip" => {
            if start.is_empty() || end.is_empty() {
                return Err("开始和结束都要填。这里不算出勤天数。".into());
            }
            if draft.kind == "trip" && place.is_empty() {
                return Err("出差要写地点".into());
            }
        }
        "punch" => {
            if start.is_empty() || note.is_empty() {
                return Err("补卡要写哪一天，以及发生了什么。不补写出勤小时。".into());
            }
        }
        "cert" => {
            if item.is_empty() || end.is_empty() {
                return Err("资质要写证件名称和登记的到期日。通过不等于已经核验。".into());
            }
        }
        "expense" => {
            if item.is_empty() || amount.is_empty() {
                return Err("报销要写事由和申请金额。金额照原文保存，未确认，不会生成费用。".into());
            }
        }
        "visit" => {
            if start.is_empty() || item.is_empty() {
                return Err("接待要写来访日期和来访人".into());
            }
        }
        "draw" | "seal" | "access" => {
            if item.is_empty() {
                return Err("事项要写清楚。通过不会改库存、放行合同或打开沙箱。".into());
            }
        }
        "resign" => {}
        _ => return Err("这种事务还没有入口".into()),
    }
    Ok(())
}

fn bound(text: &str, max: usize, label: &str) -> Result<(), String> {
    if text.chars().count() > max {
        Err(format!("{label}太长"))
    } else {
        Ok(())
    }
}

fn iso_day(text: &str) -> Option<&str> {
    let b = text.as_bytes();
    if b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && b.iter().enumerate().all(|(i, ch)| i == 4 || i == 7 || ch.is_ascii_digit())
    {
        Some(text)
    } else {
        None
    }
}

pub fn load(path: &Path) -> Book {
    let Ok(raw) = fs::read(path) else {
        return Book::default();
    };
    serde_json::from_slice(&raw).unwrap_or_default()
}

pub fn save(path: &Path, book: &Book) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("人事目录写不了：{e}"))?;
    }
    let raw = serde_json::to_vec_pretty(book).map_err(|e| format!("人事记录序列化失败：{e}"))?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, raw).map_err(|e| format!("人事记录写不了：{e}"))?;
    fs::rename(&tmp, path).map_err(|e| format!("人事记录替换失败：{e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn draft(kind: &str) -> Draft<'_> {
        Draft {
            kind,
            next_title: "",
            next_agent_id: "",
            same_agent: false,
            start: "",
            end: "",
            place: "",
            item: "",
            amount: "",
            note: "",
        }
    }

    #[test]
    fn expense_keeps_the_typed_amount_and_rejects_a_blank_one() {
        let mut blank = draft("expense");
        blank.item = "去客户现场的车票";
        assert!(check(&blank).unwrap_err().contains("申请金额"));
        blank.amount = "待财务看发票";
        assert!(check(&blank).is_ok());
    }

    #[test]
    fn promote_needs_a_title_and_dates_cannot_run_backwards() {
        assert!(check(&draft("promote")).is_err());
        let mut up = draft("promote");
        up.next_title = "客服主管";
        assert!(check(&up).is_ok());
        let mut leave = draft("leave");
        leave.start = "2026-12-20";
        leave.end = "2026-12-18";
        assert!(check(&leave).unwrap_err().contains("结束早于开始"));
        leave.end = "2026-12-22";
        assert!(check(&leave).is_ok());
    }

    #[test]
    fn transfer_resign_and_side_effects_stay_out_of_the_request() {
        let mut move_same = draft("transfer");
        move_same.next_agent_id = "cs";
        move_same.same_agent = true;
        assert!(check(&move_same).is_err());
        move_same.same_agent = false;
        move_same.next_agent_id = "finance";
        assert!(check(&move_same).is_ok());
        assert!(check(&draft("resign")).is_ok());
        let mut draw = draft("draw");
        assert!(check(&draw).unwrap_err().contains("库存"));
        draw.item = "箱式侧抽滤芯 1 件，数量以仓库实点为准";
        assert!(check(&draw).is_ok());
    }
}
