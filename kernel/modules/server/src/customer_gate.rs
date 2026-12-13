//! 客户只能谈清排的后处理产品、订单和售后。无关要求直接驳回，不调用模型。

const REJECT: &str = "这个要求与清排的产品无关，这边不能处理。请直接问后处理选型、订单、交期或售后。";

pub fn is_greeting(message: &str) -> bool {
    let trimmed = message.trim().trim_matches(|ch: char| {
        ch.is_ascii_punctuation() || matches!(ch, '。' | '！' | '？' | '~' | '～')
    });
    if trimmed.chars().count() > 12 {
        return false;
    }
    if trimmed.eq_ignore_ascii_case("hi") || trimmed.eq_ignore_ascii_case("hello") {
        return true;
    }
    const MARKS: [&str; 8] = ["你好", "您好", "在吗", "在么", "谢谢", "早上好", "下午好", "晚上好"];
    MARKS.iter().any(|mark| trimmed == *mark)
}

pub fn reject(message: &str) -> Option<&'static str> {
    let text = message.trim();
    if text.is_empty() || is_greeting(text) {
        return None;
    }
    // 写诗、算卦这类要求，就算顺口带了 DPF，也不是选型或订单。
    if off_product(text) && !product_task(text) {
        Some(REJECT)
    } else {
        None
    }
}

fn contains_any(text: &str, marks: &[&str]) -> bool {
    marks.iter().any(|mark| text.contains(mark))
}

fn product_task(text: &str) -> bool {
    const TASKS: [&str; 28] = [
        "选型", "订单", "交期", "报价", "询价", "下单", "安装", "售后", "故障", "质保", "再生", "缺料",
        "到货", "进度", "账单", "发票", "配件", "发运", "质检", "装箱", "工况", "排量", "维修", "清洗",
        "结晶", "压差", "背压", "齐套",
    ];
    contains_any(text, &TASKS)
}

fn off_product(text: &str) -> bool {
    const MARKS: [&str; 42] = [
        "写诗", "写一首", "写代码", "写程序", "编程", "代码", "翻译", "天气", "股票", "基金", "比特币", "彩票",
        "作业", "论文", "作文", "数学题", "做饭", "菜谱", "食谱", "吃什么", "吃饭", "游戏", "八卦", "算命", "占卜", "情书",
        "表白", "星座", "电影", "歌词", "笑话", "段子", "旅游", "机票", "酒店", "简历", "减肥", "讲个故事",
        "帮我写", "算卦", "算一卦", "解梦",
    ];
    contains_any(text, &MARKS)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_requests_outside_the_product() {
        assert!(reject("帮我写一首诗").is_some());
        assert!(reject("今天天气怎么样").is_some());
        assert!(reject("写一段排序代码").is_some());
        assert!(reject("这只股票能不能买").is_some());
        assert!(reject("帮我写作业").is_some());
        assert!(reject("今晚吃什么菜").is_some());
        assert!(reject("订一张去北京的机票").is_some());
        assert!(reject("讲个故事").is_some());
        assert!(reject("帮我算一卦").is_some());
        assert!(reject("写一首关于DPF的诗").is_some());
        assert!(reject("你好，帮我写一首诗").is_some());
    }

    #[test]
    fn allows_product_orders_and_greetings() {
        assert!(reject("矿卡 10L 高粉尘怎么选").is_none());
        assert!(reject("这个订单的交期到哪了").is_none());
        assert!(reject("DPF 再生失败怎么处理").is_none());
        assert!(reject("缺料到货了吗").is_none());
        assert!(reject("质保多久，售后找谁").is_none());
        assert!(reject("你好").is_none());
        assert!(reject("在吗").is_none());
        assert!(reject("帮我写一下 DPF 的选型说明").is_none());
        assert!(reject("今天天气不好，我的订单进度呢").is_none());
    }
}
