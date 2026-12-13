# 清排智造 · 多部门工作台

[![Node.js](https://img.shields.io/badge/Node.js-24.19.0-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Astro](https://img.shields.io/badge/Astro-5.18.2-BC52EE?style=for-the-badge&logo=astro&logoColor=white)](https://astro.build/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Rust](https://img.shields.io/badge/Rust-1.100.0-000000?style=for-the-badge&logo=rust&logoColor=white)](https://www.rust-lang.org/)

柴油机尾气后处理这条演示业务上的部门工作台。客服、财务、采购、制造、交付看同一份订单；部门 Agent 只起草，报价、下单、交付和验收由人确认。

官网给客户看三种封装和进度入口。员工进协同总览，只数自己部门还能处理的单和待签字的事。

![官网首页](docs/screenshots/home.png)

![客服协同总览](docs/screenshots/overview.png)

> [!IMPORTANT]
> 知识库里的数字标着「参考摘录，不是本案例已确认的产品参数、成本、报价或验收标准。数值未确认。」页面上的金额一律写成「待财务确认」，不能当成报价。

当前发布是 [v0.2.1](https://github.com/shenguang-debug/aiweb-muti-company/releases/tag/v0.2.1)。仓库公开：<https://github.com/shenguang-debug/aiweb-muti-company>。推到 `master` 后会跑 GitHub Actions（编网页、跑内核自测）。

## 快速开始

先装 [Node.js](https://nodejs.org/) 24 和 [Git](https://git-scm.com/)。不必先装 Rust；没有编译结果时，启动脚本用 `kernel/bin/ma-server.exe`。

```powershell
git clone https://github.com/shenguang-debug/aiweb-muti-company.git
Set-Location aiweb-muti-company
.\start.cmd
```

仓库已经在本机时，双击根目录的 `start.cmd`。也可以先 `Set-Location` 到仓库根目录再执行同一条。浏览器打开 <http://127.0.0.1:4310>。

同一 WiFi 的另一台电脑用 `start-lan.cmd`。脚本把这次的局域网地址复制到剪贴板，以窗口里打印的那一行为准。服务不绑 `0.0.0.0`。

登录页可以直接点示范账号，密码都是 `123456`。

| 身份 | 账号 | 先看哪里 |
| --- | --- | --- |
| 管理员 | `admin` | 员工工位里一个部门的 Agent |
| 客服 | `cs01` | 订单和审批 |
| 财务 / 采购 / 制造 / 交付 | `fin01` / `buy01` / `mfg01` / `dlv01` | 本部门手上的单 |
| 客户 | `cust01`、`cust02`、`cust03` | 订单进度，再进在线客服 |

没有模型密钥时，回答退回本地 n-gram，页面上会标明能力下降。密钥由使用方自己填。仓库里的 `studio.json` 不进 git；第一次启动若本机还没有这份文件，启动脚本会从 `kernel/var/studio.example.json` 复制一份空密钥。

## 谁看什么

客户只看本公司的订单、资料夹和对话。五个部门各自看本部门正在处理的单。管理员看全部，侧栏只有一个管理工作台，不列出所有部门 Agent。

质量、仓储、人事、研发可以起草，不代替上面五个部门做最终评判。

| 页面 | 做什么 |
| --- | --- |
| 首页 | 三种封装，以及目录里的部门数、订单状态、流程段数 |
| 客户中心 | 本公司订单、售后、沟通。没有文件的资料夹会写明 |
| 在线客服 | 转人工；可带订单、图片、文件。媒体消息不调模型 |
| 协同总览 | 只数当前账号能处理的订单和待办。动态里带单价、毛利的旧记录会改成「口径待确认」 |
| 订单 / 审批 | 本部门的单和待签字项。客户打不开这两页。金额显示待财务确认 |
| 部门对话 | 右侧可以把一张订单发给助手，气泡只留单号、客户与产品、状态与环节 |
| 任务交接 | 可以带附件。对方收下之后，环节仍由当前部门再推进 |
| 消息 | 文字，或一张图片。别的部门取不到这张图 |
| 人事 | 员工提交。只有管理员能通过或驳回。通过请假不改职务 |

## 订单

一张单从接单与选型开始，经过核价、采购、实验批、量产，到发运与签收停下。再往下推会被拒绝。

客户页和员工页在产品、数量、状态对得上时，用同一张单号。公司名对不上的新单，不会记到另一个客户账号上。

目录价只是演示参考，不进模型上下文，也不当作已确认报价。客服问价格、交期、质保时，助手写「待财务确认」。

## 助手

Agent 只起草。它不能改订单环节，不能通过审批，不能确认发运，也不能把检索到的数字说成已经核过的价格、交期或验收标准。

员工在对话里点「发给助手」时，给模型的约束还在，屏幕上不再整段贴那张单。账单库没有这个单号时，内核会附上员工订单列表里的同一张单，助手不再说系统里没有。

客户侧支持转人工。选好订单或上传文件后，员工在「客户」收件箱里能看到同一份内容；接管后才能回复，并可回传图片或文件。门户附件走 `var/portal-files`，不和内部交接文件混在一起。

## 文件插件

全站共用六种阅读器，不能按部门再造，也不能在主机上运行：文本 / Markdown、图片、PDF、Office、CSV / JSON、CAD / 3D。副本在沙箱里改，源文件不打开。制造预设带图纸，财务和采购预设带表格。质量、仓储、人事、研发走通用文本和 PDF。

## 运行边界

浏览器只连 Node。Node 听 `127.0.0.1:4310`，`/api/v1` 转到内核 `[::1]:4310`。服务不听 `0.0.0.0`。

| 事项 | 做法 |
| --- | --- |
| 口令 | argon2id。会话密钥第一次启动时写在本机 `infrastructure/local/session.key`，不进仓库 |
| 权限 | 按人和部门，不按职务头衔。默认拒绝 |
| 答案缓存 | 订单、金额、交期、缺料、开工不复用旧答案 |
| 沙箱 | `--network none`、`--read-only`、`--cap-drop ALL`、`no-new-privileges`、进程数 64、内存 128m、CPU 0.5 |
| 写文件 | 只写沙箱副本。路径越出该目录就拒绝。容器三秒没有应答时，本机脚本写同一份副本，页面会标明 |
| 插件 | 文本、图片、PDF、Office、表格、CAD / 3D。不另起进程，不上传到主机 |

Word、Excel、PowerPoint 在副本里改完再下载。PDF 只阅读和复制。更细的取舍写在 [docs/adr/0005-agent-sandbox.md](docs/adr/0005-agent-sandbox.md)。沙箱结果把「容器还是本机、有没有执行」分开返回，这是从 [Codex 的沙箱说明](https://github.com/openai/codex/blob/13c42a077c88a0d04ae7680a9891d2daf4558577/docs/sandbox.md) 和 [sandbox-runtime](https://github.com/anthropics/sandbox-runtime) 里取的边界，没有把那两个运行时接进来。

没有 Rust 时，`start.cmd` 用仓库里的 `kernel/bin/ma-server.exe`。这一份需要和 0.2.1 之后的网页一起用：客服附件、转人工、发给助手读员工订单列表，都在这个程序里。自己编译过 `kernel/target/debug/ma-server.exe` 时，启动脚本优先用编译结果。

## 记录

当前发布是 [0.2.1](docs/release-0.2.1.md)。发给助手 30/30 在 [quant-test-2026-12-13-send.md](docs/quant-test-2026-12-13-send.md)。客服附件与转人工在 [quant-test-2026-12-13-attach.md](docs/quant-test-2026-12-13-attach.md)。目录价复查在 [quant-test-2026-12-13-boundaries.md](docs/quant-test-2026-12-13-boundaries.md) 文末。

0.2.0 相对 0.1.0 的改动在 [docs/release-0.2.0.md](docs/release-0.2.0.md)。分项记录：

- [模型探针](docs/quant-test-2026-12-13.md)
- [答案边界](docs/quant-test-2026-12-13-boundaries.md)
- [部门资料](docs/quant-test-2026-12-13-depts.md)
- [请假、审批和全流程](docs/quant-test-2026-12-13-scenarios.md)
- [同一张单](docs/quant-test-2026-12-13-identity.md)
- [员工之间、沙箱内外](docs/quant-test-2026-12-13-cross.md)
- [各模块](docs/quant-test-2026-12-13-modules.md)

[0.3.0.1（money）](https://github.com/shenguang-debug/aiweb-muti-company/releases/tag/v0.3.0.1-money) 是预告，GitHub Release 只有说明，没有安装包。本地草稿说明在 [docs/release-0.3.0.1-money-preview.md](docs/release-0.3.0.1-money-preview.md)。财务简介源码在 `kernel/modules/money/`，不随预告 Release 打包。

## 从源码编译

改完源码后，本机检查：

```powershell
.\scripts\check.ps1
```

正在跑的是旁边那份 `qingpai` 时，把本仓库拷过去（不拷密钥）：

```powershell
.\scripts\sync-live.ps1
```

也可以先设 `QINGPAI_LIVE`。推到 `master` 后，GitHub Actions 会编网页并跑内核自测。

日常启动不用这一节。自行编译时用 Rust 稳定版（本机是 1.100.0）：

```powershell
npm install
npm run build -w @platform/api
npm run build -w @platform/web
cargo build -p ma-server --manifest-path kernel/Cargo.toml
```

内核程序优先用编译结果。工作目录要在 `kernel`，才能找到 `kernel/lib/pdfium.dll`。

监听地址在 `config/dev-ports.json`。`.env.example` 里的 `API_PORT=4315` 只在不走启动脚本时有用；按上面的脚本跑，网页和内核都用 4310。订单和知识库在 `kernel/var`，重启后还是那一份。

| 用途 | 本机版本 |
| --- | --- |
| 网页和接口 | Node.js 24.19.0。接口只用 Node 内置模块 |
| 网页 | Astro 5.18.2，marked 12.0.2 |
| 接口类型 | TypeScript 5.9.3 |
| 内核 | 已附带 `kernel/bin/ma-server.exe` |
| 业务库 | SQLite。Node 用 `node:sqlite`，内核库在 `kernel/var/sql` |
| PDF | `kernel/lib/pdfium.dll` |

## 依赖

1. [astro](https://github.com/withastro/astro)（MIT）
2. [marked](https://github.com/markedjs/marked)（MIT）
3. [rusqlite](https://github.com/rusqlite/rusqlite)（MIT）
4. [serde](https://github.com/serde-rs/serde)（MIT OR Apache-2.0）
5. [serde_json](https://github.com/serde-rs/json)（MIT OR Apache-2.0）
6. [tiktoken-rs](https://github.com/zurawiki/tiktoken-rs)（MIT）
7. [zip](https://github.com/zip-rs/zip2)（MIT）
8. [image](https://github.com/image-rs/image)（MIT OR Apache-2.0）
9. [roxmltree](https://github.com/RazrFalcon/roxmltree)（MIT OR Apache-2.0）
10. [calamine](https://github.com/tafia/calamine)（MIT）
11. [ocrs](https://github.com/robertknight/ocrs)（MIT OR Apache-2.0）
12. [rten](https://github.com/robertknight/rten)（MIT OR Apache-2.0）
13. [sha2](https://github.com/RustCrypto/hashes)（MIT OR Apache-2.0）
14. [argon2](https://github.com/RustCrypto/password-hashes)（MIT OR Apache-2.0）
15. [aes-gcm](https://github.com/RustCrypto/AEADs)（Apache-2.0 OR MIT）
16. [base64](https://github.com/marshallpierce/rust-base64)（MIT OR Apache-2.0）
17. [rand](https://github.com/rust-random/rand)（MIT OR Apache-2.0）
18. [ureq](https://github.com/algesten/ureq)（MIT OR Apache-2.0）
19. [pdfium-render](https://github.com/ajrcarey/pdfium-render)（MIT OR Apache-2.0）
20. [Mem0](https://github.com/mem0ai/mem0)（Apache-2.0）
21. [Letta](https://github.com/letta-ai/letta)（Apache-2.0）
22. [Graphiti](https://github.com/getzep/graphiti)（Apache-2.0）
23. [Hermes Agent](https://github.com/NousResearch/hermes-agent)（MIT）
24. [GPTCache](https://github.com/zilliztech/GPTCache)（MIT）
25. [vLLM](https://github.com/vllm-project/vllm)（Apache-2.0）
26. [SGLang](https://github.com/sgl-project/sglang)（Apache-2.0）
27. [LLMLingua](https://github.com/microsoft/LLMLingua)（MIT）
28. [Codex](https://github.com/openai/codex)（Apache-2.0）
29. [sandbox-runtime](https://github.com/anthropics/sandbox-runtime)（Apache-2.0）

## 声明

本仓库和打开后的网页只做演示。页面上的选型、进度和部门接力，用来看一条订单怎么从客服交到交付，不向任何人出售总成，也不构成报价、质保或排放合格承诺。页脚写的是同一句：页面数字尚未确认，不构成报价或质保承诺。

账号名称是虚构的。东岭工程机械、鲁南农机合作社、江城物流，以及客服、财务、采购、制造、交付和管理员，都是演示身份。密码 `123456` 只给本机登录页用，不要拿到别的系统上。仓库里没有会话密钥、登录令牌和模型密钥；第一次启动才会在本机生成 `infrastructure/local/session.key`。

知识库正文标着：「参考摘录，不是本案例已确认的产品参数、成本、报价或验收标准。数值未确认。」目录里的封装说明、首页上的个数、测试记录里的毫秒和条数，都按这句话读。协同总览的旧动态里如果还写着单价、成本或毛利，页面会改成「口径待确认」。订单金额没有写进发布说明。

部门助手只起草。质量、仓储、人事、研发可以写草稿，不代替客服、财务、采购、制造、交付做最终评判。客户说出写诗、天气、股票、吃饭这类和后处理无关的要求时，直接驳回。订单、金额、交期、缺料、开工不进答案缓存；其余同类问题可能命中上一句，命中只说明复用了刚答过的内容。

后处理相关内容来自已公开的资料，由 AI 从网页上收集。资料若有错误，请见谅。收集的段落如果和某份手册、图纸或企业页面重合，或者触犯某家企业的权利，请联系 2038117934@qq.com，按来信做删除处理。删的是仓库里的摘录和页面上的对应句子，不表示已经审查过全部公开来源。

服务不听 `0.0.0.0`。文件先在沙箱副本里改：默认无网络、根目录只读、去掉全部 capability，并限制进程数和内存。容器三秒内没有应答时，同一份脚本在本机写副本，隔离比容器弱，页面会标明。固定插件不在主机上另起进程，也没有插件市场。演示数据里有的编号在账号库对不上，那些断号没有被补成新的客户或员工。
