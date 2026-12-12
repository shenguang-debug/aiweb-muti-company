//! Agent 内核：一 agent 一文件夹、一沙盒；A2A 消息 + 工作流交接。
//!
//! 设计边界：
//! - agent 目录里只有声明式配置：agent.json / prompt.md / skills/*.md / tools 清单
//! - 工具是内核内置的纯函数 + 沙盒文件访问，没有 shell、没有外部 HTTP
//! - 模型调用在宿主侧完成，且只允许本机 127.0.0.1（Ollama）
//! - agent 之间不直接调用，全部通过 Kernel::dispatch / 工作流交接物

pub mod agent;
pub mod kernel;
pub mod memory;
pub mod model;
pub mod sandbox;
pub mod server;
pub mod tools;
pub mod types;

pub use agent::{Agent, RunOut, ToolTrace};
pub use kernel::{Kernel, StepHandoff, StepRun, WorkflowRun};
pub use types::{AgentCard, Message, Task, Workflow};
