# 清排智造 · 多部门工作台

[![Node.js](https://img.shields.io/badge/Node.js-24.19.0-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Astro](https://img.shields.io/badge/Astro-5.18.2-BC52EE?style=for-the-badge&logo=astro&logoColor=white)](https://astro.build/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Rust](https://img.shields.io/badge/Rust-1.100.0-000000?style=for-the-badge&logo=rust&logoColor=white)](https://www.rust-lang.org/)

柴油机尾气后处理这条演示业务上的部门工作台。客服、财务、采购、制造、交付看同一份订单；部门 Agent 只起草，报价、下单、交付和验收由人确认。

[概览](#概览) · [功能](#功能) · [技术架构](#技术架构) · [开始使用](#开始使用) · [演示](#演示) · [开源仓库](#开源仓库)

![首页](docs/screenshots/home.png)

> [!IMPORTANT]
> 知识库正文标着「参考摘录，不是本案例已确认的产品参数、成本、报价或验收标准。数值未确认。」摘录里的数字不能当成已定的产品参数、成本、报价或验收标准。

## 概览

订单穿过五个部门时，进度原先停在聊天记录和各人自己的表格里。下一部门看不到上一部门交了什么，也看不到为什么被退回。

工作台把交接绑在流程上。每一步由下一个部门接收；交付这一步要各部门都通过才算交完。部门记忆要管理员合并进该部门的知识文件，不会自动进公司知识库。

客户入口是东岭工程机械、鲁南农机合作社、江城物流。浏览器打开 `http://127.0.0.1:4310`。

首页右边现在是三种封装的介绍，下面四个数来自目录：3 种外形、9 个部门、5 个订单状态、5 段流程。员工登录后进协同总览，只数这个账号能处理的订单和待办。说明里不再贴旧的总览图，那张图把单价、成本和毛利写成了已经核完的数。

## 功能

首页把选型、报价、制造、交付和售后放在同一条进度上。员工工作台有总览、订单、审批、部门对话、任务交接、消息和人事。管理台侧栏底部是当前管理员账号；人事里可以提交晋升、调岗、离职、请假、调休、加班、补卡、出差、报销、资质、接待、领料、用印和权限。通过之前不改职务、不挪人、不停账号。报销金额和证件到期只保留申请原文，未确认。

客户用自己的账号看本公司订单。员工新建订单时，公司名对不上就不会记到另一个账号上。

订单里的 Word、Excel、PowerPoint 在沙箱副本里改，再下载成 docx、xlsx、pptx。PDF 只阅读和复制，图纸只登记文件名。管理员打开 IT 工作台，把固定插件拖进沙盒后，页面写明这次是容器写入还是本机脚本写入；插件进程不启动，也不上传到主机。知识检索优先用已经放进 `kernel/var/vector` 的向量。模型不可用时退回本地 n-gram，并标明能力下降。模型地址和密钥由使用方自己填，仓库里的 `apiKey` 是空的。

## 技术架构

浏览器只连 Node。Node 听 `127.0.0.1:4310`，同一 WiFi 时再加本机局域网地址；它发出 Astro 静态页，业务库用 SQLite。`/api/v1` 转到 Rust 内核 `[::1]:4310`。内核负责 Agent、工具、知识检索、答案缓存和上下文。订单、报价、金额、交期一类问题不进答案缓存。内核自己的库在 `kernel/var/sql`。

口令用 argon2id 保存。仓库里没有会话密钥、登录令牌和 AI 密钥；第一次启动会在本机生成 `infrastructure/local/session.key`。

权限按人和部门算，不按职务头衔放行。只读身份即使被写进一条允许规则，也不能改数据、不能执行。默认拒绝，显式拒绝优先于允许。超级管理员对管理类资源有隐式允许，出口、审批和业务门闩不在其内。订单必须指向同一客户、同一商机下已经由人批准的报价版本。

> [!WARNING]
> 服务不听 `0.0.0.0`。文件先在任务沙箱里改：默认无网络、根目录只读、去掉全部 capability、限制进程数和内存。容器三秒内没有应答时，同一份脚本在本机写副本，隔离比容器弱。固定插件不在主机上另起进程，也没有插件市场。

## 沙箱

沙箱只做两件事：部门改文件时写副本，管理员在 IT 页把既有插件放进同一套写入里看边界。没有插件市场，也不能往清单外再加一种插件。

容器参数沿用现在这组，没有改：`--network none`、`--read-only`、`--cap-drop ALL`、`no-new-privileges`、进程数 64、内存 128m、CPU 0.5。`infrastructure/sandbox/docker-compose.yml` 里是客服、财务、采购、制造、交付这五个部门；实际写入不靠这份编排，而是每次 `docker run`。三秒内容器没有应答，就用本机的 `mirror-file.mjs` 写同一份副本，页面会标成「本机脚本写入，容器没有应答」。

IT 拖进去的不是新代码。六种固定插件（文本、图片、PDF、Office、表格、CAD / 3D）各写一份 `it-部门-插件.txt`，写完再读回来，确认文件还在 IT 这个沙盒编号下面。返回里 `executed` 和 `published` 都是 false。刷新 IT 页会把已经写下的副本列出来。对话只把这份名单交给 IT 的 Agent。

看过两个公开仓库，没有把它们接进来。[Codex 的沙箱说明](https://github.com/openai/codex/blob/13c42a077c88a0d04ae7680a9891d2daf4558577/docs/sandbox.md) 把「能不能写、网络开没开」写进每次结果，所以这里把容器或本机、网络、有没有执行分开返回。[sandbox-runtime](https://github.com/anthropics/sandbox-runtime) 默认不放行写入，允许的目录要单独列；这边对应的是副本路径必须落在沙盒目录内，越界就拒绝。gVisor 和 Firecracker 没换上，换了就会另起一套运行时。Agent 仍然不能执行用户文件或高风险命令，见 `docs/adr/0005-agent-sandbox.md`。

## 开始使用

本机用 Node.js 24.19.0 跑通。装好 [Node.js](https://nodejs.org/) 后，在仓库根目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-all.ps1
```

然后打开 `http://127.0.0.1:4310`。不必先装 Rust。没有编译结果时，启动脚本用 `kernel/bin/ma-server.exe`。工作目录要在 `kernel`，才能找到 `kernel/lib/pdfium.dll`。

要给同一 WiFi 的另一台电脑用：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/lan.ps1
```

这一行会抓当前 WiFi 地址。服务没开时会启动，并把局域网地址复制到剪贴板，形如 `http://192.168.x.x:4310`。地址随这次联网变化，以终端打印的那一行为准。

监听地址在 `config/dev-ports.json`：`host` 是 `127.0.0.1`，`port` 是 `4310`。环境变量模板是 `.env.example`。

```
HOST=127.0.0.1
API_PORT=4315
DATABASE_PATH=infrastructure/local/demo.sqlite
SESSION_TTL_SECONDS=28800
```

按启动脚本跑的时候，网页和内核都用 4310，不读 `API_PORT`。`SESSION_TTL_SECONDS` 是 Node 侧会话秒数。订单和知识库在 `kernel/var`，重启后还在。仓库不带登录会话，打开后要重新登录。

从源码重新编译时，使用 Rust 稳定版（本机是 1.100.0），然后执行 `npm install`、`npm run build -w @platform/api`、`npm run build -w @platform/web`，以及 `cargo build -p ma-server --manifest-path kernel/Cargo.toml`。内核程序优先用编译结果。

| 用途 | 本机版本 |
| --- | --- |
| 运行网页和接口 | Node.js 24.19.0，接口只用 Node 内置模块 |
| 网页 | Astro 5.18.2，marked 12.0.2 |
| 重新编译接口 | TypeScript 5.9.3 |
| 内核 | 已附带 `kernel/bin/ma-server.exe`；自行编译使用本机 Rust 1.100.0 |
| 业务库 | SQLite。Node 用 `node:sqlite`，内核库在 `kernel/var/sql` |
| PDF 阅读 | `kernel/lib/pdfium.dll`，绑定代码在 `kernel/vendor/pdfium-render` |

## 演示

示范账号密码都是 `123456`。登录页芯片里也能点到这些账号。

| 身份 | 账号 |
| --- | --- |
| 管理员 | `admin` |
| 客服 | `cs01` |
| 财务 | `fin01` |
| 采购 | `buy01` |
| 制造 | `mfg01` |
| 交付 | `dlv01` |
| 客户 | `cust01`、`cust02`、`cust03` |

建议按这个顺序点：管理员打开员工工位，看一个部门的 Agent 配置；客服用 `cs01` 打开订单和审批；客户用 `cust01` 看订单进度，再进在线客服。没有模型密钥时，回答退回本地 n-gram，页面上会标明能力下降。2026-12-13 用真实接口跑过的记录在 [docs/quant-test-2026-12-13.md](docs/quant-test-2026-12-13.md)。同一天在 `fix/answer-boundaries` 上补测耗时、token、命中率和上下文超限，见 [docs/quant-test-2026-12-13-boundaries.md](docs/quant-test-2026-12-13-boundaries.md)。员工再问同类的选型、交接或手册问题时，先用本部门刚答过的内容。客户提出写诗、天气、股票这类和后处理无关的要求，直接驳回。补上销售、售后和质量、仓储、人事、研发的工作说明后再测 35 条，记录在 [docs/quant-test-2026-12-13-depts.md](docs/quant-test-2026-12-13-depts.md)。请假、审批和一张客户订单从接单走到发运的记录在 [docs/quant-test-2026-12-13-scenarios.md](docs/quant-test-2026-12-13-scenarios.md)。客户、员工和管理看同一张单的记录在 [docs/quant-test-2026-12-13-identity.md](docs/quant-test-2026-12-13-identity.md)。员工之间、员工与管理、沙箱内外的记录在 [docs/quant-test-2026-12-13-cross.md](docs/quant-test-2026-12-13-cross.md)。各模块去掉没有库可对的数字后再测，记录在 [docs/quant-test-2026-12-13-modules.md](docs/quant-test-2026-12-13-modules.md)。每次回答都会写明知识库命中了几条；两秒内没有向量，就说明这次没有引用。数值未确认。密钥不在仓库里。0.2.0 相对 0.1.0 的改动和这几轮量化在 [docs/release-0.2.0.md](docs/release-0.2.0.md)。

## 开源仓库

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

## 免责声明

账号名称是虚构的。后处理相关内容来自已公开的资料，由 AI 从网页上收集；资料若有错误，请见谅。本网页只做演示。收集的资料如果触犯某家企业的权利，请联系 2038117934@qq.com 做删除处理。
