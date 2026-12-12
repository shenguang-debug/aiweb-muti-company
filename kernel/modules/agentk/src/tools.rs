//! 内置工具：纯函数 + 沙盒文件，不含任何联网能力。
//!
//! agent 只能用 manifest 里声明的工具；工具 id 不在注册表或未声明 → 拒绝。

use serde_json::{json, Value};

use crate::memory::Memory;
use crate::sandbox::Sandbox;

pub struct ToolSpec {
    pub id: &'static str,
    pub name: &'static str,
    pub description: &'static str,
}

pub const TOOLS: &[ToolSpec] = &[
    ToolSpec {
        id: "memory.search",
        name: "查记忆",
        description: "input={\"query\":\"...\",\"k\":5}；返回该 agent 的长期记忆",
    },
    ToolSpec {
        id: "memory.write",
        name: "写记忆",
        description: "input={\"text\":\"...\"}；写一条长期事实",
    },
    ToolSpec {
        id: "calc",
        name: "计算",
        description: "input={\"expr\":\"(8*22400)*0.3\"}；四则运算，支持括号",
    },
    ToolSpec {
        id: "now",
        name: "时间",
        description: "input={}；返回当前时间",
    },
    ToolSpec {
        id: "text.stats",
        name: "文本统计",
        description: "input={\"text\":\"...\"}；字数/行数/词数",
    },
    ToolSpec {
        id: "fs.read",
        name: "读文件",
        description: "input={\"path\":\"memory/state.json\"}；只能读 agent 沙盒内",
    },
    ToolSpec {
        id: "fs.write",
        name: "写文件",
        description: "input={\"path\":\"notes/a.md\",\"text\":\"...\"}；只能写 agent 沙盒内",
    },
];

pub fn spec(id: &str) -> Option<&'static ToolSpec> {
    TOOLS.iter().find(|t| t.id == id)
}

pub fn run(
    tool: &str,
    input: &Value,
    memory: &mut Memory,
    sandbox: &Sandbox,
    allowed: &[String],
) -> Result<Value, String> {
    if !allowed.iter().any(|t| t == tool) {
        return Err(format!("工具 {tool} 没有在 agent 清单里声明，沙盒拒绝"));
    }
    let arg = |k: &str| input.get(k).and_then(|v| v.as_str()).unwrap_or("");
    match tool {
        "memory.search" => {
            let q = arg("query");
            let k = input.get("k").and_then(|v| v.as_u64()).unwrap_or(5) as usize;
            let hits: Vec<Value> = memory
                .recall(q, k)
                .into_iter()
                .map(|f| json!({"text": f.text, "at": f.at}))
                .collect();
            Ok(json!({"query": q, "hits": hits}))
        }
        "memory.write" => {
            let text = arg("text");
            if text.trim().is_empty() {
                return Err("text 不能为空".into());
            }
            let f = memory.remember(text);
            Ok(json!({"ok": true, "fact": f}))
        }
        "calc" => {
            let expr = arg("expr");
            let v = eval(expr)?;
            Ok(json!({"expr": expr, "value": v}))
        }
        "now" => Ok(json!({"epochMs": crate::types::now_ms()})),
        "text.stats" => {
            let t = arg("text");
            let chars = t.chars().count();
            let lines = t.lines().count();
            let words = t.split_whitespace().count();
            Ok(json!({"chars": chars, "lines": lines, "words": words}))
        }
        "fs.read" => {
            let p = arg("path");
            let text = sandbox.read(p)?;
            Ok(json!({"path": p, "text": text}))
        }
        "fs.write" => {
            let p = arg("path");
            sandbox.write(p, arg("text"))?;
            Ok(json!({"path": p, "ok": true}))
        }
        _ => Err(format!("未知工具 {tool}")),
    }
}

/* ---------------------------------------------------------------- 四则运算 */

pub fn eval(expr: &str) -> Result<f64, String> {
    let mut p = Parser {
        s: expr.chars().collect(),
        i: 0,
    };
    let v = p.expr()?;
    p.ws();
    if p.i != p.s.len() {
        return Err(format!("表达式有多余字符：{}", expr));
    }
    Ok(v)
}

struct Parser {
    s: Vec<char>,
    i: usize,
}

impl Parser {
    fn ws(&mut self) {
        while self.i < self.s.len() && self.s[self.i].is_whitespace() {
            self.i += 1;
        }
    }

    fn peek(&mut self) -> Option<char> {
        self.ws();
        self.s.get(self.i).copied()
    }

    fn expr(&mut self) -> Result<f64, String> {
        let mut v = self.term()?;
        loop {
            match self.peek() {
                Some('+') => {
                    self.i += 1;
                    v += self.term()?;
                }
                Some('-') => {
                    self.i += 1;
                    v -= self.term()?;
                }
                _ => return Ok(v),
            }
        }
    }

    fn term(&mut self) -> Result<f64, String> {
        let mut v = self.factor()?;
        loop {
            match self.peek() {
                Some('*') => {
                    self.i += 1;
                    v *= self.factor()?;
                }
                Some('/') => {
                    self.i += 1;
                    let d = self.factor()?;
                    if d == 0.0 {
                        return Err("除以 0".into());
                    }
                    v /= d;
                }
                _ => return Ok(v),
            }
        }
    }

    fn factor(&mut self) -> Result<f64, String> {
        match self.peek() {
            Some('(') => {
                self.i += 1;
                let v = self.expr()?;
                if self.peek() != Some(')') {
                    return Err("括号不匹配".into());
                }
                self.i += 1;
                Ok(v)
            }
            Some('-') => {
                self.i += 1;
                Ok(-self.factor()?)
            }
            Some(_) => {
                let start = self.i;
                while self.i < self.s.len()
                    && (self.s[self.i].is_ascii_digit() || self.s[self.i] == '.')
                {
                    self.i += 1;
                }
                let num: String = self.s[start..self.i].iter().collect();
                num.parse().map_err(|_| format!("不是数字：{num}"))
            }
            None => Err("表达式不完整".into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn arithmetic() {
        assert_eq!(eval("(8*22400)*0.3").unwrap(), 53760.0);
        assert!(eval("1/0").is_err());
        assert!(eval("1+").is_err());
    }
}
