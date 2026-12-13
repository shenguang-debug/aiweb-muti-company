//! 知识问答的短期语义缓存。
//!
//! 只缓存不涉及订单、报价、金额的问法。相似问题用二字窗口打分，
//! 命中就不再调模型。订单和价格仍走工具和业务库。

use std::time::{Duration, Instant};

const TTL: Duration = Duration::from_secs(10 * 60);
const MAX_ITEMS: usize = 48;

struct Item {
    at: Instant,
    agent_id: String,
    question: String,
    answer: String,
}

pub struct AnswerCache {
    items: Vec<Item>,
}

impl AnswerCache {
    pub fn new() -> Self {
        Self { items: Vec::new() }
    }

    pub fn lookup(&mut self, agent_id: &str, question: &str) -> Option<String> {
        if operational(question) {
            return None;
        }
        let now = Instant::now();
        self.items.retain(|item| now.saturating_duration_since(item.at) < TTL);
        self.items
            .iter()
            .rev()
            .find(|item| item.agent_id == agent_id && similar(&item.question, question))
            .map(|item| item.answer.clone())
    }

    pub fn store(&mut self, agent_id: &str, question: &str, answer: &str) {
        if operational(question) || !storable(answer) {
            return;
        }
        self.items.push(Item {
            at: Instant::now(),
            agent_id: agent_id.to_string(),
            question: question.trim().to_string(),
            answer: answer.trim().to_string(),
        });
        if self.items.len() > MAX_ITEMS {
            let drop = self.items.len() - MAX_ITEMS;
            self.items.drain(0..drop);
        }
    }
}

/// 订单、报价、金额、交期一类问题不进答案缓存。
pub fn operational(question: &str) -> bool {
    const MARKS: [&str; 15] = [
        "订单", "报价", "价格", "金额", "多少钱", "交期", "进度", "账单", "成本", "单价", "库存",
        "付款", "定金", "尾款", "货期",
    ];
    MARKS.iter().any(|mark| question.contains(mark))
}

/// 这些工具的结果跟订单或价格有关，不能用旧答案代替。
pub fn factual_tool(id: &str) -> bool {
    let id = id.to_ascii_lowercase();
    id.starts_with("orders")
        || id.starts_with("bills")
        || id.starts_with("parts")
        || id.contains("price")
        || id.contains("invoice")
}

pub fn storable(answer: &str) -> bool {
    let answer = answer.trim();
    !answer.is_empty()
        && !answer.contains('¥')
        && !answer.contains("价格")
        && !answer.contains("报价")
        && !answer.contains("金额")
}

fn similar(cached: &str, query: &str) -> bool {
    let cached = cached.trim().to_lowercase();
    let query = query.trim().to_lowercase();
    if cached.is_empty() || query.is_empty() {
        return false;
    }
    if cached == query {
        return true;
    }
    let score = crate::memory::text_score(&query, &cached);
    let windows = query.chars().count().saturating_sub(1) as i32;
    windows >= 6 && score >= 6 && score * 2 >= windows
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skips_price_and_order_questions() {
        let mut cache = AnswerCache::new();
        cache.store("cs", "箱式侧抽适合什么工况", "非道路和高粉尘优先箱式侧抽。");
        assert!(cache.lookup("cs", "箱式侧抽适合哪些工况").is_some());
        assert!(cache.lookup("cs", "这张订单进度到哪了").is_none());
        cache.store("cs", "箱式报价多少钱", "参考价待财务确认");
        assert!(cache.lookup("cs", "箱式报价多少钱").is_none());
    }
}
