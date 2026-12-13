# 清排智造 · 多部门工作台

![Node.js](https://img.shields.io/badge/Node.js-24-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Astro](https://img.shields.io/badge/Astro-5.16-BC52EE?style=for-the-badge&logo=astro&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-1.75-000000?style=for-the-badge&logo=rust&logoColor=white)

## 介绍

清排智造是柴油机尾气后处理这条演示业务上的部门工作台。客服、销售、技术、财务看同一份订单；部门 Agent 可以起草，报价、下单、交付和验收由人确认。知识库正文标着「参考摘录」，数值未确认，不能当成已定的产品参数、成本、报价或验收标准。

浏览器只打开 `http://127.0.0.1:4310`。客户入口是东岭工程机械、鲁南农机合作社、江城物流。

![首页](docs/screenshots/home.png)

首页把这条订单从选型到交付的进度放在一起。员工登录后进入协同总览，只看到自己账号能处理的订单和待办。

![协同总览](docs/screenshots/overview.png)

## 功能

- 首页展示选型、报价、制造、交付和售后进度。
- 员工工作台有总览、订单、审批、任务交接，以及客服等工作台。
- 部门 Agent 按当前节点起草，工具记录留在会话旁边。模型地址和密钥由使用方自己填。
- 客户用自己的账号看本公司订单。员工新建订单时，公司名对不上就不会记到另一个账号上。
- 订单里的 Word、Excel、PowerPoint 在沙箱副本里改，再下载成 docx、xlsx、pptx。PDF 只阅读和复制。图纸只登记文件名。
- 知识检索优先用已经放进 `kernel/var/vector` 的向量。模型不可用时退回本地 n-gram，并标明能力下降。

## 解决了什么

一条订单要穿过客服、销售、技术、财务。以前进度停在聊天记录和各人自己的表格里，下一部门不知道上一部门交了什么、为什么被退回。

这个工作台把交接绑在流程上。每一步由下一个部门接收，交付这一步要各部门都通过才算交完。Agent 不能自己把报价、订单、交付或验收定案。部门记忆要管理员合并进该部门的知识文件，不会自动进公司知识库。

## 优势

网页、接口和 Windows 内核程序已经放在仓库里。本机有 Node.js 24 就能按下面的脚本启动，不必先装 Rust。

权限按人和部门算，不按职务头衔放行。只读身份即使被写进一条允许规则，也不能改数据、不能执行。超级管理员对管理类资源有隐式允许，出口、审批和业务门闩不在其内。订单必须指向同一客户、同一商机下已经由人批准的报价版本。

## 安全

服务只绑 `127.0.0.1` 和 `[::1]`，不听 `0.0.0.0`。Node 在 IPv4 的 4310 提供网页和业务库，并把 `/api/v1` 转到 IPv6 的 `[::1]:4310`，那里是 Rust 内核。

口令用 argon2id 保存。仓库里没有会话密钥、登录令牌和 AI 密钥；第一次启动会在本机生成 `infrastructure/local/session.key`。部门 Agent 的 `apiKey` 是空的。

默认拒绝，显式拒绝优先于允许。文件先在任务沙箱里改：默认无网络、根目录只读、去掉全部 capability、限制进程数和内存。容器三秒内没有应答时，同一份脚本在本机写副本，隔离比容器弱。固定插件不在主机上另起进程，也没有插件市场。

## 安装与运行

安装 Node.js 24。在仓库根目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-all.ps1
```

然后打开 `http://127.0.0.1:4310`。要给同一 WiFi 的另一台电脑用，在仓库根目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/lan.ps1
```

这一行会抓当前 WiFi 地址。服务没开时会启动，并把局域网地址复制到剪贴板，形如 `http://192.168.x.x:4310`。地址随这次联网变化，以终端打印的那一行为准。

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

登录页芯片里也能点到这些账号。订单和知识库在 `kernel/var`，重启后还在。仓库不带登录会话，打开后要重新登录。

监听地址在 `config/dev-ports.json`：`host` 是 `127.0.0.1`，`port` 是 `4310`。环境变量模板是 `.env.example`。

```
HOST=127.0.0.1
API_PORT=4315
DATABASE_PATH=infrastructure/local/demo.sqlite
SESSION_TTL_SECONDS=28800
```

按启动脚本跑的时候，网页和内核都用 4310，不读 `API_PORT`。`SESSION_TTL_SECONDS` 是 Node 侧会话秒数。

从源码重新编译时，再安装 Rust 1.75 或更新的稳定版，然后执行 `npm install`、`npm run build -w @platform/api`、`npm run build -w @platform/web`，以及 `cargo build -p ma-server --manifest-path kernel/Cargo.toml`。内核程序优先用编译结果；没有编译结果时用 `kernel/bin/ma-server.exe`。工作目录要在 `kernel`，才能找到 `kernel/lib/pdfium.dll`。

| 用途 | 依赖 |
| --- | --- |
| 运行网页和接口 | Node.js 24，接口只用 Node 内置模块 |
| 网页 | Astro ^5.16.0，marked ^12.0.2 |
| 重新编译接口 | TypeScript ^5.9.3 |
| 内核 | 已附带 `kernel/bin/ma-server.exe`；自行编译需要 Rust 1.75+ |
| 业务库 | SQLite。Node 用 `node:sqlite`，内核库在 `kernel/var/sql` |
| PDF 阅读 | `kernel/lib/pdfium.dll`，绑定代码在 `kernel/vendor/pdfium-render` |

## 开源许可

本仓库采用 MIT 许可，全文在 [LICENSE](LICENSE)。可以复制、修改和再发布，保留版权声明和许可声明即可。软件按原样提供，没有担保。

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

内核速度、缓存、记忆和上下文对照过的公开方案。构建调用的是上面 19 个。

20. [Mem0](https://github.com/mem0ai/mem0)（Apache-2.0）
21. [Letta](https://github.com/letta-ai/letta)（Apache-2.0）
22. [Graphiti](https://github.com/getzep/graphiti)（Apache-2.0）
23. [Hermes Agent](https://github.com/NousResearch/hermes-agent)（MIT）
24. [GPTCache](https://github.com/zilliztech/GPTCache)（MIT）
25. [vLLM](https://github.com/vllm-project/vllm)（Apache-2.0）
26. [SGLang](https://github.com/sgl-project/sglang)（Apache-2.0）
27. [LLMLingua](https://github.com/microsoft/LLMLingua)（MIT）

## 免责声明

账号名称是虚构的。后处理相关内容来自已公开的资料，由 AI 从网页上收集；资料若有错误，请见谅。本网页只做演示。收集的资料如果触犯某家企业的权利，请联系 2038117934@qq.com 做删除处理。
