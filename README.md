# 清排智造

<p align="center">
  <strong>面向柴油尾气后处理演示场景的多部门协作工作台</strong><br />
  从选型、核价到采购、制造与交付，在同一条订单流程中协作；Agent 起草建议，关键决策由人确认。
</p>

<p align="center">
  <a href="https://github.com/shenguang-debug/aiweb-muti-company"><img alt="GitHub repository" src="https://img.shields.io/badge/GitHub-源代码-181717?logo=github"></a>
  <a href="https://github.com/shenguang-debug/aiweb-muti-company/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/shenguang-debug/aiweb-muti-company?style=flat"></a>
  <a href="https://github.com/shenguang-debug/aiweb-muti-company/blob/master/LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-blue.svg"></a>
  <img alt="Node.js 24.19.0" src="https://img.shields.io/badge/Node.js-24.19.0-339933?logo=nodedotjs&logoColor=white">
  <img alt="Astro 5.18.2" src="https://img.shields.io/badge/Astro-5.18.2-BC52EE?logo=astro&logoColor=white">
  <img alt="Rust 1.100.0" src="https://img.shields.io/badge/Kernel-Rust%201.100.0-000000?logo=rust&logoColor=white">
</p>

**[GitHub 源码仓库](https://github.com/shenguang-debug/aiweb-muti-company)** · [快速开始](#快速开始) · [功能概览](#功能概览) · [安全与数据边界](#安全与数据边界) · [测试说明](#版本与测试说明)

> 本项目是可本机运行、可检查源码的演示系统，不是可直接用于商业生产的报价、订单、排放认证或企业安全平台。请先阅读本文的[免责声明](#声明)。

## 产品一览

清排智造用一条柴油尾气后处理订单流程，演示客户门户、部门协作、Agent 辅助、审批和本地数据管理如何配合。它适合体验产品流程、查看实现方式和开展二次开发；页面中的案例与数据不代表真实业务承诺。

![清排智造门户首页](docs/screenshots/home.png)

![清排智造员工协同总览](docs/screenshots/overview.png)

## 功能概览

- **客户门户**：浏览演示产品、提交需求、查看本人账号下的订单进度，并通过在线客服沟通。
- **部门工作区**：客服、技术、采购、财务、仓储、制造、交付围绕同一条九环流程处理各自环节；员工界面按部门显示工作入口。
- **部门 Agent**：为对话、订单查询和任务交接提供辅助。Agent 可以整理信息和起草内容，不能代替人员核价、审批、放行或验收。
- **订单与交接**：展示从接单选型、核价、采购、制造到发运签收的阶段变化，并记录部门间交接。
- **知识检索与记忆**：从本地知识内容中检索参考资料；部门记忆按权限隔离，管理合并需要人工审核。
- **文件与沙箱**：支持文本、图片、PDF、Office、表格及 CAD / 3D 等预览场景；可编辑内容先写入副本，PDF 按只读方式处理。
- **本地内核与数据**：Rust 内核提供业务 API；Node.js 网关提供 Web/API 入口；SQLite 与知识数据默认落在本机项目数据目录。

### 部门如何协作

| 环节 | 负责部门 | 工作示例 |
| --- | --- | --- |
| 订单确认 | 客服 | 记录需求、提供结构倾向、形成订单草稿 |
| 技术分析 | 技术 | 拆解需求，输出方案与零件明细 |
| 采购确认 | 采购 | 整理物料缺口与采购交接（审批） |
| 资金确定 | 财务 | 复核金额、账期与信用（审批） |
| 货物登记 | 仓储 | 到货清点、批次登记与入库 |
| 样件制造 | 制造 | 试制样件，登记用料与参数（审批） |
| 技术测试 | 技术 | 台架与一致性验证（审批） |
| 批量生产 | 制造 | 量产排程、质检与入库（审批） |
| 交付发运 | 交付 | 发运、签收与售后入口（审批） |

工作台中的部门摘要有些是演示内容，并非所有看板都已连接实时业务数据。具体页面会标明参考值或待人工确认的信息；请勿据此执行真实采购、生产或交付决策。

## 快速开始

### Windows 一键启动

需要 Node.js 24 或更新版本。克隆仓库后，在仓库根目录运行启动脚本：

```powershell
git clone https://github.com/shenguang-debug/aiweb-muti-company.git
Set-Location aiweb-muti-company
.\start.cmd
```

浏览器访问 <http://127.0.0.1:4310>。在同一局域网内体验时，运行 `start-lan.cmd`，并使用终端打印的局域网地址。不要将服务改为监听所有网络接口。

首次运行会打开初始化向导，用来设置公司、部门、员工、流程与本地数据。演示环境可能使用初始口令 `123456`；请在本机首次配置时立即更改，不要在互联网环境或其他系统中复用。

### 演示账号

本机演示账号统一口令为 `123456`，仅用于本地演示。登录页提供员工与客户的快捷登录按钮；如下表所列：

| 账号 | 姓名 | 角色 / 部门 |
| --- | --- | --- |
| `admin` | 管理员 | 管理台 `/workspace/admin/` |
| `cs01` | 李倩 | 客服 |
| `tech01` | 孙工 | 技术 |
| `buy01` | 赵岩 | 采购 |
| `fin01` | 王敏 | 财务 |
| `cc01` | 吴敏 | 仓储 |
| `mfg01` | 陈立 | 制造 |
| `dlv01` | 周航 | 交付 |
| `IT01` | 王磊 | IT |
| `rs01` | 杨亮 | 人事 |
| `cust01` | 东岭工程机械 | 客户（陈经理） |
| `cust02` | 鲁南农机合作社 | 客户（李社长） |
| `cust03` | 江城物流 | 客户（王经理） |

### 从源码构建与检查

日常启动可使用仓库提供的 Windows 脚本。修改源码或单独执行检查时，需要 Node.js 24、npm 和 Rust 稳定版：

```powershell
npm ci
npm run check -w @platform/api
npm run build -w @platform/web
cargo test -p ma-server --manifest-path kernel/Cargo.toml -- --test-threads=1
```

运行仓库完整测试：

```powershell
npm test
```

完整发布构建脚本为 `npm run build`，会构建 Hermes Agent、API 与网页；本地启动入口是 `start.cmd`。仓库也包含打包内核程序，启动脚本会按已有构建情况选择可用程序。

环境变量模板见仓库根目录的 [`.env.example`](.env.example)：复制为 `.env` 后，可按本机需要调整监听地址、API 端口、SQLite 数据路径和会话有效期。默认只监听本机回环地址，不要改成对公网开放。依赖清单见本文的[依赖与参考方案](#依赖与参考方案)；Node.js 依赖记录在 `package.json` 与 `package-lock.json`，Rust 依赖记录在 `kernel/Cargo.toml`。

## 架构与数据

```text
Browser
  └─ Node.js gateway :4310
       ├─ Astro static web
       ├─ TypeScript API / local SQLite
       └─ Rust kernel 127.0.0.1:4316
            ├─ order state and workflow
            ├─ department Agent and retrieval
            └─ local files, SQL and vector knowledge
```

默认启动配置中，浏览器连接 Node.js 网关；网关再访问只绑定本机回环地址的 Rust 内核。业务数据、知识索引、会话密钥和上传文件属于运行时本地数据，不应提交到公开仓库或复制到不受信任的机器。

## 安全与数据边界

- **认证与权限**：管理 API 需要管理员会话；Agent API 需要有效员工或管理员会话，并在服务端检查部门范围。仅在界面隐藏入口不构成权限控制。
- **部门隔离**：员工 API 默认限制在本人部门；客户只能访问本人账号范围内的门户数据；管理角色按授权查看跨部门信息。
- **人类审批**：Agent 的输出是草稿或辅助建议。订单状态推进、报价确认、审批、发运等关键动作不能由 Agent 自动代替人员确认。
- **文件处理**：可编辑文件优先在沙箱副本中处理。容器不可用时，某些本机回退路径的隔离强度较低；不要把它当作对抗恶意文件的强安全边界。
- **沙箱归属**：沙箱镜像绑定首次创建它的员工，其他账号不能凭 UUID 读取或导出；敏感级别文件不允许从沙箱导出。
- **文件分类**：分类服务只在本机运行，输出仅作为建议，由服务端校验后落库；高敏分类会同步到知识文档与分块，检索端不返回敏感或机密内容。
- **文件变更审核**：敏感文件的写回与版本恢复需要另一名员工针对具体提案和源版本批准；审批记录落库，不能由前端开关、请求参数或 Agent 代替，同一条审批不能重放。
- **上下文上限**：客户会话上限 64K、员工上限 256K，按真实 token 计量并在网关执行，不能被模型名称或请求参数抬高。
- **客户通道**：客户会话只回答授权范围内的问题，不执行工具、代码、文件修改或写回；该限制由服务端执行，不依赖提示词。
- **网络暴露**：局域网模式用于可信网络中的演示。项目不应被直接暴露到公网；使用前应结合部署环境配置网络隔离、访问控制、备份和密钥管理。
- **凭据**：仓库提供的是演示身份和本地开发数据，不提供生产身份管理。初始化后修改默认口令，并自行管理模型提供方密钥。

该项目尚未经过独立渗透测试或第三方安全认证。自动化测试通过只说明对应测试用例通过，不等同于没有漏洞，也不构成适用于生产环境的安全保证。

## 项目结构

| 路径 | 内容 |
| --- | --- |
| `apps/web/` | Astro 门户、工作台页面、前端脚本与样式 |
| `services/api/` | Node.js 网关、TypeScript API 与集成测试 |
| `kernel/modules/` | Rust 业务内核、状态、流程、Agent、检索与服务模块 |
| `agents/hermes/` | Hermes Agent 实现与沙箱相关代码 |
| `infrastructure/` | 演示数据、知识资料、本地运行配置与规则 |
| `migrations/` | 数据库迁移脚本 |
| `docs/` | 架构、测试记录、发布记录与现有截图 |

## 版本与测试说明

仓库包含多个时间点的量化测试记录。记录中的样本、阈值和结果属于各自报告当时的测试，不应被解释成当前版本的统一正确率、生产 SLA 或持续安全证明。执行最新代码请以本机实际运行的测试命令和输出为准。

## 依赖与参考方案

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
20. [Hermes Agent](https://github.com/NousResearch/hermes-agent)（MIT）

前 19 项是程序直接使用或打包的依赖；第 20 项 Hermes Agent 在 `agents/hermes` 有对应的本地实现，作为设计参考保留。其余仅作设计对照、代码中没有实际引用的参考项目未列入本清单。

## 团队信息

**星译队**

| 成员 | 分工 |
| --- | --- |
| 杨国政 | aiweb 搭建负责人，负责代码调试与审核 |
| 张鸿一 | PPT、技术文档与演示视频 |
| 宿洺硕 | 初期 AI 框架、参考仓库与 AI 搭建提示词 |

## 参与贡献

开始修改前请阅读 [`CONTRIBUTING.md`](CONTRIBUTING.md)。涉及权限、数据范围、Agent 工具或沙箱行为时，请同时补充对应测试；不要将本地数据库、密钥、会话令牌或客户文件提交到仓库。

## 开源许可

本项目按仓库根目录 [`LICENSE`](LICENSE) 中的 MIT License 授权。第三方依赖和随附组件可能有各自的版权与许可要求，请以其项目内的许可文件为准。

## 声明

本仓库和打开后的网页只做演示。页面上的选型、进度和部门接力，用来看一条订单怎么从客服交到交付，不向任何人出售总成，也不构成报价、质保或排放合格承诺。页脚写的是同一句：页面数字尚未确认，不构成报价或质保承诺。

账号名称是虚构的。东岭工程机械、鲁南农机合作社、江城物流，以及客服、财务、采购、制造、交付和管理员，都是演示身份。密码 `123456` 只给本机登录页用，不要拿到别的系统上。仓库里没有会话密钥、登录令牌和模型密钥；第一次启动才会在本机生成 `infrastructure/local/session.key`。

知识库正文标着：「参考摘录，不是本案例已确认的产品参数、成本、报价或验收标准。数值未确认。」目录里的封装说明、首页上的个数、测试记录里的毫秒和条数，都按这句话读。协同总览的旧动态里如果还写着单价、成本或毛利，页面会改成「口径待确认」。订单金额没有写进发布说明。

部门助手只起草。质量、仓储、人事、研发可以写草稿，不代替客服、财务、采购、制造、交付做最终评判。客户说出写诗、天气、股票、吃饭这类和后处理无关的要求时，直接驳回。订单、金额、交期、缺料、开工不进答案缓存；其余同类问题可能命中上一句，命中只说明复用了刚答过的内容。

后处理相关内容来自已公开的资料，由 AI 从网页上收集。资料若有错误，请见谅。收集的段落如果和某份手册、图纸或企业页面重合，或者触犯某家企业的权利，请联系 2038117934@qq.com，按来信做删除处理。删的是仓库里的摘录和页面上的对应句子，不表示已经审查过全部公开来源。

服务不听 `0.0.0.0`。文件先在沙箱副本里改：默认无网络、根目录只读、去掉全部 capability，并限制进程数和内存。容器三秒内没有应答时，同一份脚本在本机写副本，隔离比容器弱，页面会标明。固定插件不在主机上另起进程，也没有插件市场。演示数据里有的编号在账号库对不上，那些断号没有被补成新的客户或员工。
