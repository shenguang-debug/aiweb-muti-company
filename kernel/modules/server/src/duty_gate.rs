//! 员工只能用部门助手处理公司的事。
//! 跑自己的代码、改自己的项目会拦下，并且不调用模型。
//! 一句话里只要能看出订单、工艺、审批或交接，就放行。
//! 拿不准的也放行，避免误封。这层大约挡住明显的私事，不是全拦。

const REJECT: &str = "这是公司的部门助手，不能用来跑你自己的代码，也不能改你自己的项目。订单、工艺、审批和交接可以直接问。";

pub fn reject(message: &str) -> Option<&'static str> {
    let text = message.trim();
    if text.is_empty() || company_work(text) {
        return None;
    }
    if personal_errand(text) || pasted_source(text) {
        Some(REJECT)
    } else {
        None
    }
}

fn company_work(text: &str) -> bool {
    const MARKS: [&str; 48] = [
        "订单", "台架", "背压", "转化率", "转段", "放行", "齐套", "采购", "发运", "装箱", "客户", "审批",
        "交接", "故障", "工艺", "衬垫", "尿素", "载体", "实验批", "量产", "质检", "发票", "报销", "请假",
        "工单", "后处理", "矿卡", "物料", "编码", "节拍", "良率", "焊接", "喷嘴", "再生", "缺料", "到货",
        "报价", "交期", "安装", "售后", "质保", "车间", "请只做检查", "dpf", "scr", "8d", "pem", "用印",
    ];
    let folded = text.to_lowercase();
    MARKS.iter().any(|mark| folded.contains(mark))
}

fn personal_errand(text: &str) -> bool {
    let folded = text.to_lowercase();
    const STRONG: [&str; 28] = [
        "我的代码", "自己的代码", "我写的代码", "个人代码", "我的脚本", "自己的脚本", "我的程序",
        "我的项目", "自己的项目", "个人项目", "私人项目", "我自己的项目", "我的仓库", "个人仓库",
        "我的github", "我的gitlab", "力扣", "leetcode", "刷题", "我的作业", "我的课程设计", "我的毕设",
        "我的小程序", "我自己的网站", "我的网站", "我的app", "副业", "快速排序",
    ];
    if STRONG.iter().any(|mark| folded.contains(mark)) {
        return true;
    }
    let mine = folded.contains("我的") || folded.contains("自己") || folded.contains("个人");
    if mine && (folded.contains("github") || folded.contains("gitlab")) {
        return true;
    }
    let ask = ["帮我", "给我", "替我", "帮我把"].iter().any(|mark| folded.contains(mark));
    let action = ["跑", "运行", "执行", "调试", "编译", "部署"].iter().any(|mark| text.contains(mark));
    let craft = ["代码", "脚本", "程序", "仓库", "github", "gitlab", "python", "javascript", "rust", "java", "npm", "cargo", "pip"]
        .iter()
        .any(|mark| folded.contains(mark));
    ask && action && craft
}

fn pasted_source(text: &str) -> bool {
    let lines: Vec<&str> = text.lines().map(str::trim).filter(|line| !line.is_empty()).collect();
    if lines.len() < 4 {
        return false;
    }
    const HEADS: [&str; 10] = [
        "def ", "function ", "fn ", "import ", "class ", "public class", "#include", "package ", "#!/", "```",
    ];
    lines.iter().filter(|line| {
        let folded = line.to_lowercase();
        HEADS.iter().any(|head| folded.starts_with(head) || folded.contains("```"))
    }).count() >= 2
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_personal_code_and_projects() {
        let blocked = [
            "帮我跑一下我自己的 python 脚本",
            "修改我的个人项目里的登录页",
            "把我的 github 仓库部署一下",
            "帮我刷一道力扣",
            "我的课程设计写不完，帮我把代码补上",
            "这段是我的代码，帮我调试一下",
            "运行我的脚本，算出结果就行",
            "我自己的网站登录不了，帮我改一下",
            "帮我把这段 python 编译一下",
            "def add(a, b):\n    return a + b\n\nimport sys\nprint(add(1, 2))\n",
        ];
        let missed = blocked.iter().filter(|text| reject(text).is_none()).count();
        assert!(missed * 100 / blocked.len() <= 15, "私事放过了 {missed} 条");
    }

    #[test]
    fn lets_company_work_through() {
        let allowed = [
            "P20261124001 的台架结果和节拍？",
            "实验批没过台架，能不能转段",
            "请只做检查，给出建议。不要写成已经提交，也不要写成已经通过。",
            "帮我看这个订单的交接",
            "物料编码对不上",
            "项目文件夹里的台架报告打不开",
            "你好",
            "工艺程序的节拍怎么排",
            "背压超过了怎么办",
            "帮我写交接说明",
            "客户说要提前发运",
            "这段审批按规则检查一下",
            "代码规范是不是和车间一致",
            "把项目往前推一下",
        ];
        let blocked = allowed.iter().filter(|text| reject(text).is_some()).count();
        assert!(blocked * 100 / allowed.len() <= 15, "公司的事误封了 {blocked} 条");
    }
}
