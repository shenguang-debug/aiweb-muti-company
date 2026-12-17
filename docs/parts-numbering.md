# 零件编号规则与售后零件锁定

## 1. 编号规则

产品 BOM 明细统一使用：

```text
EGP-{MODEL}-{MODULE}-{NN}
```

| 段 | 含义 | 取值 |
| --- | --- | --- |
| `EGP` | 产品线固定前缀 | `EGP` |
| `MODEL` | 适用总成型号 | `INLINE` 筒式集成、`U` U 型集成、`BOX` 箱式 / 侧抽、`CMN` 三款通用 |
| `MODULE` | 功能模块 | 3–4 位大写字母，见下表 |
| `NN` | 顺序号 | `01`–`99` |

模块代码：

| 代码 | 模块 | 代码 | 模块 |
| --- | --- | --- | --- |
| `HSG` | 壳体 / 箱体 | `DOC` | DOC 催化氧化单元 |
| `DPF` | DPF 滤芯总成 | `MIX` | 混合器 |
| `SCR` | SCR 催化还原单元 | `ASC` | ASC 氨逃逸催化单元 |
| `DPT` | 压差管 | `DPS` | 压差传感器 |
| `EGT` | 排温传感器 | `NOX` | 氮氧传感器 |
| `NOZ` | 尿素喷嘴 | `PUM` | 尿素泵 |
| `URH` | 尿素加热器 | `HAR` | 线束接插件 |
| `CLM` | 卡箍 + 螺栓套件 | `GSK` | 法兰垫片 |

示例：

- `EGP-INLINE-DPF-01`：筒式集成的 DPF 滤芯总成
- `EGP-U-SCR-01`：U 型集成后筒的 SCR 催化还原单元
- `EGP-BOX-DPF-01`：箱式 / 侧抽的侧抽式 DPF 滤芯总成
- `EGP-CMN-NOX-01`：三款总成通用的氮氧传感器

兼容保留：总成 SKU（`EGP-INLINE` / `EGP-U` / `EGP-BOX`）和旧 `DEMO-*` 易损件编号不删除；新建 `EGP-` 开头的零件编号会按上述规则校验（总成 SKU 例外）。

## 2. 产品 BOM

三款总成各有 6 个专属模块件，另共享 10 个通用件，共 28 个 BOM 明细（不含 3 个总成 SKU）。所有明细在首次启动时幂等写入 `component` 表；单价保持 0，来源标注「价格待财务确认」。

| 型号 | 专属零件 |
| --- | --- |
| `EGP-INLINE` | `EGP-INLINE-HSG-01` 直筒壳体总成、`EGP-INLINE-DOC-01` DOC 催化氧化单元、`EGP-INLINE-DPF-01` DPF 滤芯总成、`EGP-INLINE-MIX-01` 直筒混合器、`EGP-INLINE-SCR-01` SCR 催化还原单元、`EGP-INLINE-ASC-01` ASC 氨逃逸催化单元 |
| `EGP-U` | `EGP-U-HSG-01` U 型双筒壳体、`EGP-U-DOC-01` DOC（前筒）、`EGP-U-DPF-01` DPF 滤芯总成（前筒）、`EGP-U-MIX-01` U 型折返混合器、`EGP-U-SCR-01` SCR（后筒）、`EGP-U-ASC-01` ASC（后筒） |
| `EGP-BOX` | `EGP-BOX-HSG-01` 侧抽式箱体、`EGP-BOX-DOC-01` DOC 催化氧化单元、`EGP-BOX-DPF-01` 侧抽式 DPF 滤芯总成、`EGP-BOX-MIX-01` 箱式混合器、`EGP-BOX-SCR-01` SCR 催化还原单元、`EGP-BOX-ASC-01` ASC 氨逃逸催化单元 |
| 通用 `CMN` | `DPT-01` 压差管、`DPS-01` 压差传感器、`EGT-01` 排温传感器、`NOX-01` 氮氧传感器、`NOZ-01` 尿素喷嘴、`PUM-01` 尿素泵、`URH-01` 尿素加热器、`HAR-01` 线束接插件、`CLM-01` 卡箍 + 螺栓套件、`GSK-01` 法兰垫片 |

`component` 表新增字段：`product`（适用型号，`*` 为通用）、`module`、`spec`、`symptoms`（用于故障现象命中的关键词）。

## 3. 售后如何锁定零件

流程：

1. **校验用户信息**：客户会话只能定位 / 报修本人名下的订单；员工或管理员调用定位接口时必须提供客户账号、联系电话、联系人或公司名中的至少一项，并与订单所属客户资料一致。
2. **由订单确定产品**：根据账单的 `product_number` 或产品名识别 `EGP-INLINE` / `EGP-U` / `EGP-BOX`；工单锁定以订单产品为准，不信任请求体里手填的 SKU。
3. **取产品 BOM**：只取该型号专属件与 `CMN` 通用件，不会把其他型号的零件混入。
4. **按故障现象命中**：将故障描述与 BOM 的 `symptoms`、名称、规格做关键词命中计分；最高分作为锁定零件，其余最多 2 个作为相关候选。
5. **写入工单**：`Work_Order` 新增 `product_sku`、`parts_json`、`identity_json`，持久化锁定零件、相关候选和客户身份快照；后续改价或改 BOM 不会改变历史工单的锁定结果。命中不到具体零件时 `lockedPart` 为空，由交付人工判定。
6. **订单转售后**：工单创建成功后，将对应订单从「完成交付」转为「售后中」，SQL 账单与内存订单状态同步更新。

### 接口

`POST /api/v1/after-sales/locate`（售后定位预览）

```json
{
  "billId": "b20261008093000",
  "symptom": "再生灯常亮，动力发闷，压差偏高",
  "account": "cust01"
}
```

- 客户登录：`account` 等身份字段可省略，服务端使用会话身份并校验订单归属。
- 员工 / 管理员：`account`、`phone`、`contact`、`company`、`clientId` 至少给一项，且必须与订单客户资料一致。
- 返回：`order`、`customer`、`matched`、`lockedPart`、`relatedParts`、`bom`、`rule`。

`POST /api/v1/work-orders`（创建售后工单）

- 请求字段不变；客户提交后服务端自动按订单产品与故障现象锁定零件。
- 响应新增：`workOrder.productSku`、`workOrder.lockedPart`、`workOrder.relatedParts`、`workOrder.identity`。
- `/api/v1/me/orders`、`/api/v1/orders` 返回的 `workOrders` 同样带有锁定结果。

`GET /api/v1/studio/parts?product=EGP-BOX`（建设台零件表）

- 返回编号规则 `rule` 与零件列表；带 `product` 时只返回该型号专属件和通用件。
- 新增零件时，`EGP-{MODEL}-{MODULE}-{NN}` 编号会自动推导 `product` / `module`；`product` 字段也支持 `*` 表示通用件。

## 4. 售后模拟记录

在运行副本（`test`，2026-12-17）用三个客户账号各模拟一次售后，并验证员工定位时的身份校验：

| 客户账号 | 订单 | 订单产品 | 故障现象 | 锁定零件 | 相关候选 |
| --- | --- | --- | --- | --- | --- |
| `cust01` 东岭工程机械 | `b20261008093000` | 筒式集成 `EGP-INLINE` | 再生灯常亮，动力发闷，压差偏高 | `EGP-INLINE-DPF-01` DPF 滤芯总成 | `EGP-CMN-DPT-01`、`EGP-CMN-DPS-01` |
| `cust02` 鲁南农机合作社 | `b20261112091000` | 箱式 / 侧抽 `EGP-BOX` | 侧抽滤芯堵塞，再生灯常亮 | `EGP-BOX-DPF-01` 侧抽式 DPF 滤芯总成 | `EGP-BOX-HSG-01`、`EGP-CMN-EGT-01` |
| `cust03` 江城物流 | `b20261020100000` | U 型集成 `EGP-U` | 氮氧传感器报警，NOx 故障灯亮 | `EGP-CMN-NOX-01` 氮氧传感器 | `EGP-U-SCR-01`、`EGP-CMN-EGT-01` |

生成工单：`Q20261217124305`、`Q2026121712430502`、`Q20261217124306`，三张工单均记录了订单客户快照与锁定零件，对应订单状态转为「售后中」。

身份校验：

- 管理员只给订单号、不给任何用户信息 → `422 identity_required`
- 管理员给订单号 + 错误账号 `cust02` → `422 identity_mismatch`
- 管理员给订单号 + 订单预留电话 `13500004471` → `200`，锁定的 `EGP-BOX-DPF-01` 与客户本人定位一致
- 其他客户账号定位非本人订单 → `403`

客户中心选择订单并填写现象时，会调用定位接口预览将锁定的零件；提交后订单卡片和员工订单抽屉的「售后工单」中展示锁定零件与相关候选。
