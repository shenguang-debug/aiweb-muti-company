//! 员工和 Agent 的短期答案缓存，用来缩短同类问题的等待。
//!
//! 问题本身涉及订单、客户、金额、交期或测试编号时不进缓存。
//! 选型、工况、交接清单这类回答可以命中，即使正文里写了「价格待确认」。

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
        if business_fact(question) {
            return None;
        }
        let now = Instant::now();
        self.items.retain(|item| now.saturating_duration_since(item.at) < TTL);
        let exact = question.trim();
        self.items
            .iter()
            .rev()
            .find(|item| {
                item.agent_id == agent_id
                    && !business_fact(&item.question)
                    && (item.question.trim() == exact || similar(&item.question, question))
            })
            .map(|item| item.answer.clone())
    }

    pub fn store(&mut self, agent_id: &str, question: &str, answer: &str) {
        if business_fact(question) || !storable(answer) {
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

/// 订单、客户、金额、交期、测试编号一类问题不进答案缓存。
pub fn operational(question: &str) -> bool {
    business_fact(question)
}

/// 问题或答案里出现这些业务事实时，不能拿另一句相似问题的旧答案来回复。
pub fn business_fact(text: &str) -> bool {
    const MARKS: [&str; 27] = [
        "订单", "报价", "价格", "金额", "多少钱", "交期", "进度", "账单", "成本", "单价", "库存",
        "付款", "定金", "尾款", "货期", "客户", "测试编号", "测试号", "缺料", "到货", "齐套", "替代",
        "开工", "质检", "毛利", "回款", "账期",
    ];
    MARKS.iter().any(|mark| text.contains(mark)) || has_test_code(text)
}

fn has_test_code(text: &str) -> bool {
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let boundary = i == 0 || !chars[i - 1].is_ascii_alphanumeric();
        if boundary && (chars[i] == 'Q' || chars[i] == 'q') {
            let mut j = i + 1;
            while j < chars.len() && chars[j].is_ascii_digit() {
                j += 1;
            }
            if j > i + 1 {
                return true;
            }
        }
        if chars[i] == '编' && chars.get(i + 1) == Some(&'号') {
            if chars.get(i + 2).is_some_and(|ch| ch.is_ascii_alphanumeric()) {
                return true;
            }
        }
        i += 1;
    }
    false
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
        && !answer.contains("测试编号")
        && !answer.contains("测试号")
        && !has_test_code(answer)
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
        cache.store("cs", "箱式侧抽适合什么工况", "非道路和高粉尘优先箱式侧抽。价格待财务确认。");
        assert!(cache.lookup("cs", "箱式侧抽适合哪些工况").is_some());
        assert!(cache.lookup("cs", "这张订单进度到哪了").is_none());
        cache.store("cs", "箱式报价多少钱", "参考价待财务确认");
        assert!(cache.lookup("cs", "箱式报价多少钱").is_none());
        cache.store("cs", "上次那个结论再说一遍", "测试编号 Q5 的旧答案");
        assert!(cache.lookup("cs", "上次那个结论再说一遍").is_none());
        assert!(cache.lookup("cs", "这个客户的交期").is_none());
        assert!(cache.lookup("delivery", "再看一下 Q5").is_none());
        cache.store("buy", "尿素喷嘴缺料到货了吗", "没有到货记录，日期待确认。");
        assert!(cache.lookup("buy", "尿素喷嘴缺料什么时候到").is_none());
    }
}
