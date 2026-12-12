# 清排智造 · 多部门工作台

![Node.js](https://img.shields.io/badge/Node.js-24-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Astro](https://img.shields.io/badge/Astro-5.16-BC52EE?style=for-the-badge&logo=astro&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-1.75-000000?style=for-the-badge&logo=rust&logoColor=white)
![Star](https://img.shields.io/badge/Star-%E2%98%85-e3b341?style=for-the-badge&logo=github&logoColor=white)

清排智造是给柴油机尾气后处理这条演示业务用的部门工作台。客服、销售、技术、财务在同一套订单上交接；内核里的部门 Agent 可以起草，报价、下单、交付和验收必须由人确认。知识库正文标着「参考摘录」，数值未确认，不能当成已定的产品参数、成本、报价或验收标准。

## 项目介绍

打开浏览器只访问 `http://127.0.0.1:4310`。页面上能看总览、订单、任务交接和各部门工作台。客户入口用三个示范公司：东岭工程机械、鲁南农机合作社、江城物流。

![首页](docs/screenshots/home.png)

首页给出这条订单从选型到交付的进度。员工登录后进入协同总览，只看到自己账号能处理的订单和待办。

![协同总览](docs/screenshots/overview.png)

部门 Agent 的模型地址留着空位，密钥是空的。使用方在工作台里自己填写。没有可用的模型时，检索退回本地 n-gram，并标明能力下降。MCP 没有向外连接，固定插件不在主机上执行。

## 技术架构

网页由 Astro 5 编成静态文件，Node 在 `127.0.0.1:4310` 把它送出去，同时打开 `infrastructure/local/demo.sqlite`，处理权限、文件和业务库。浏览器里的部门对话、订单和交接走 `/api/v1`，Node 转到 `[::1]:4310` 上的 Rust 内核。两个进程共用端口号 4310，分别绑在 IPv4 和 IPv6 的本机地址上，不监听 `0.0.0.0`。

内核文件是 `kernel/bin/ma-server.exe`，工作目录是 `kernel`，这样才能找到 `kernel/lib/pdfium.dll`。订单、零件、故障和客服会话在 `kernel/var/sql`，知识库向量在 `kernel/var/vector/kb_manual.db`，正文副本在 `docs/kb`。

选中订单里的源文件后，系统在用户文件夹写一份沙箱副本，源文件只读，不进容器。Word、Excel、PowerPoint 可以在副本里改，再下载成 docx、xlsx、pptx。PDF 只提供阅读和复制，不渲染页面，也不改写。图纸只登记文件名；要新格式时在插件页发给 IT，不会自动安装。容器三秒内没有应答时，同一份脚本在本机写副本，隔离比容器弱。

## 安装与运行

本机安装 Node.js 24。这份文件夹里已经带好网页、接口和内核程序，在文件夹根目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-all.ps1
```

然后打开 `http://127.0.0.1:4310`。

示范账号密码都是 `123456`。

| 身份 | 账号 |
| --- | --- |
| 管理员 | `admin` |
| 客服 | `cs01` |
| 财务 | `fin01` |
| 采购 | `buy01` |
| 制造 | `mfg01` |
| 交付 | `dlv01` |
| 客户 | `cust01`、`cust02`、`cust03` |

登录页芯片里也能点到这些账号。订单和知识库已经在 `kernel/var` 里，重启后还在。这份副本不带登录会话，打开后需要重新登录。

从源码重新编译时，再安装 Rust 1.75 或更新的稳定版，然后在仓库根目录执行 `npm install`、`npm run build -w @platform/api`、`npm run build -w @platform/web`，以及 `cargo build -p ma-server --manifest-path kernel/Cargo.toml`。

## 环境配置

监听地址写在 `config/dev-ports.json`：`host` 为 `127.0.0.1`，`port` 为 `4310`。环境变量模板是根目录的 `.env.example`。

```
HOST=127.0.0.1
API_PORT=4315
DATABASE_PATH=infrastructure/local/demo.sqlite
SESSION_TTL_SECONDS=28800
```

按当前启动脚本跑起来时，网页和内核都用 4310，不读上面的 `API_PORT`。`SESSION_TTL_SECONDS` 是 Node 侧会话秒数。第一次启动如果没有 `infrastructure/local/session.key`，程序会在本机生成 32 字节密钥，这个文件不要提交。

AI 密钥用环境或工作台填写，不要写进仓库。部门 Agent 目前的 `apiKey` 全是空字符串。

依赖清单：

| 用途 | 依赖 |
| --- | --- |
| 运行网页和接口 | Node.js 24，接口只用 Node 内置模块 |
| 网页 | Astro ^5.16.0，marked ^12.0.2 |
| 接口类型检查 | TypeScript ^5.9.3，仅重新编译时需要 |
| 内核 | 已附带 `kernel/bin/ma-server.exe`；自行编译需要 Rust 1.75+ |
| 业务库 | SQLite，Node 用 `node:sqlite`，内核库在 `kernel/var/sql` |
| PDF 阅读 | `kernel/lib/pdfium.dll` |

## 借鉴

工作台左侧会话、右侧当前节点，用法参考 [Hermes Agent](https://github.com/NousResearch/hermes-agent)。界面的中性层级参考 [Astryx](https://github.com/meta/astryx)，页面没有使用它的 React 组件。项目上下文、任务记录和记忆的交互概念参考 [Orkas](https://github.com/Orkas-AI/Orkas)。PDF 阅读用的是 [pdfium-render](https://github.com/ajrcarey/pdfium-render) 0.9.6，源码在 `kernel/vendor/pdfium-render`。
