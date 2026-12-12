//! 统计口径（对应网页 `store.ts` 的 stats）。

use ma_model::{civil_from_days, now_ms, AppState, Approval, ApprovalStatus, OrderStatus};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct StatusCounts {
    pub unpaid: usize,
    pub making: usize,
    pub ready: usize,
    pub aftersales: usize,
    pub done: usize,
}

impl StatusCounts {
    pub fn total(&self) -> usize {
        self.unpaid + self.making + self.ready + self.aftersales + self.done
    }

    pub fn open(&self) -> usize {
        self.total() - self.done
    }

    pub fn as_pairs(&self) -> [(&'static str, usize); 5] {
        [
            ("unpaid", self.unpaid),
            ("making", self.making),
            ("ready", self.ready),
            ("aftersales", self.aftersales),
            ("done", self.done),
        ]
    }
}

pub fn counts(s: &AppState) -> StatusCounts {
    let mut out = StatusCounts::default();
    for o in &s.orders {
        match o.status {
            OrderStatus::Unpaid => out.unpaid += 1,
            OrderStatus::Making => out.making += 1,
            OrderStatus::Ready => out.ready += 1,
            OrderStatus::Aftersales => out.aftersales += 1,
            OrderStatus::Done => out.done += 1,
        }
    }
    out
}

pub fn pending(s: &AppState) -> Vec<&Approval> {
    s.approvals
        .iter()
        .filter(|a| a.status == ApprovalStatus::Pending)
        .collect()
}

pub fn open_orders(s: &AppState) -> usize {
    s.orders
        .iter()
        .filter(|o| o.status != OrderStatus::Done)
        .count()
}

/// 本月交付数：按 UTC+8 的月份口径（网页用本机时区，业务在中国区）。
pub fn month_delivered(s: &AppState) -> usize {
    let ms = now_ms() + 8 * 3_600_000;
    let days = ms.div_euclid(86_400);
    let (_, month, _) = civil_from_days(days);
    s.orders
        .iter()
        .filter(|o| o.status == OrderStatus::Done)
        .filter(|o| {
            let due = o.due_at + 8 * 3_600_000;
            let (_, due_month, _) = civil_from_days(due.div_euclid(86_400));
            due_month == month
        })
        .count()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::seed::fresh;

    #[test]
    fn counts_match_seed() {
        let s = fresh();
        let c = counts(&s);
        assert_eq!(c.total(), 8);
        assert_eq!(c.unpaid, 2);
        assert_eq!(c.making, 2);
        assert_eq!(c.ready, 1);
        assert_eq!(c.aftersales, 1);
        assert_eq!(c.done, 2);
        assert_eq!(c.open(), 6);
        assert_eq!(open_orders(&s), 6);
        assert_eq!(pending(&s).len(), 3);
    }

    #[test]
    fn month_delivered_is_non_negative() {
        let s = fresh();
        assert!(month_delivered(&s) <= s.orders.len());
    }
}
