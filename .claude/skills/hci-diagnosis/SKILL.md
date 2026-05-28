---
name: hci-diagnosis
description: >
  诊断 BLE（低功耗蓝牙）广播通信问题，通过分析 HCI 日志文件。
  当用户提到 BLE 广播问题、蓝牙广播调试、扫描过滤器调试、广播数据未收到、HCI 日志分析、
  或者需要诊断为什么一个 BLE 设备收不到另一个设备的广播时，使用此 skill。
  也适用于用户提供了 HCI/BTSnoop 日志文件并要求分析 BLE 通信的场景，
  即使用户没有明确提到"广播"或"诊断"。支持 BTSnoop (.log) 和 hcidump 文本格式。
  支持单端日志（一个或多个文件）和双端日志（用 ::: 分隔两组文件）。
---

# BLE 广播诊断

通过分析 BLE 设备的 HCI 日志，诊断广播通信问题。支持单端和双端两种模式。

## 工作原理

使用内置的 Node.js 分析脚本：
1. 解析 HCI 日志文件（BTSnoop 或 hcidump 格式），同端多文件自动合并排序
2. 单端模式：自动识别设备的收发角色，分析完整行为
3. 双端模式：自动识别收端/发端，进行跨设备关联和时间同步
4. 输出 JSON 报告供解读

## 执行步骤

### 第零步：确认日志角色（单端模式）

当用户只提供了一份日志（或一组同端日志，未用 `:::` 分隔）时，**必须先询问用户该日志的角色**：

> 该日志是哪个角色的设备？
> 1. **收端** — 该设备负责扫描和接收广播
> 2. **发端** — 该设备负责发送广播
> 3. **收发端** — 该设备同时收发广播

说明：
- 如果用户已明确说明角色（如"这是收端的日志"），则直接使用用户指定的角色，跳过此步
- 如果用户提供了两组文件并用 `:::` 分隔，则为双端模式，脚本会自动识别角色，也跳过此步
- 用户选择后，将该信息用于辅助解读 JSON 报告中 `role` 字段和 `hasReceiverBehavior` / `hasTransmitterBehavior`

### 第一步：运行分析脚本

**重要：文件路径必须使用绝对路径。** 如果用户提供了相对路径或仅文件名，先使用 `realpath` 或 `resolve` 转换为绝对路径再传入脚本。

```bash
# 单端分析（一个或多个文件）
node <skill-dir>/scripts/ble-diagnose.js /absolute/path/to/file1.log [file2.log ...]

# 双端分析（用 ::: 分隔两端的文件）
node <skill-dir>/scripts/ble-diagnose.js /path/to/rx1.log [rx2.log ...] ::: /path/to/tx1.log [tx2.log ...]
```

- **单端模式**：传入一个或多个文件，所有文件合并为同一设备的时间线，分析收端行为（扫描配置、广播上报）和发端行为（广播数据、启停时间）
- **双端模式**：用 `:::` 分隔两组文件，每组可包含多个文件。脚本自动识别哪组是收端、哪组是发端
- 文件顺序不影响结果
- 需要 Node.js 14+ 支持 ES module

如果脚本执行失败：
- **ENOENT 错误**：文件路径不是绝对路径，或文件不存在。用 `ls` 确认文件实际位置后重试
- 确认文件是有效的 BTSnoop 或 hcidump 格式
- 确认文件未损坏或为空
- 向用户报告错误信息

### 第二步：解读 JSON 输出

#### 判断分析模式

检查 JSON 中的 `mode` 字段：
- `"single-side"` — 单端分析模式（一端设备，可能多个文件）
- `"dual-side"` — 双端分析模式（两端设备，跨设备关联）

#### 单端模式解读

```js
{
  mode: "single-side",
  role: "receiver" | "transmitter" | "dual" | "unknown",
  roleEvidence: string,
  hasReceiverBehavior: boolean,
  hasTransmitterBehavior: boolean,
  files: [{ path, packetCount, format, timeRange }],  // 合并的文件列表
  packetCount: number,    // 合并后的总包数
  format: string,
  timeRange: { start, end, durationMs },
  connectionEvents: [...],
  receiver: { ... } | null,
  transmitter: { ... } | null,
  correlation: { ... },
  businessIdentifiers: { ... },
  diagnosis: { summary, issues, warnings }
}
```

呈现时：
1. 说明设备的角色（收端/发端/同时收发），列出合并了哪些文件
2. 如果有收端行为，展示扫描配置（APCF 过滤器、扫描启停）和收到的广播报告（地址、RSSI、AD 结构、时间间隙）
3. 如果有发端行为，展示广播数据内容和启停时间线
4. 如果同时收发，展示自关联匹配结果
5. 给出诊断结论和建议

#### 双端模式解读

##### 角色识别
`roleAssignment` 说明哪组是收端、哪组是发端：
- `receiver` / `transmitter`：值为 `"sideA"` 或 `"sideB"`
- `receiverFiles` / `transmitterFiles`：每组的文件路径列表
- `confidence`：识别置信度
- `evidence`：评分依据

##### 时间同步
如果 `timeSync.connections` 有数据：
- 说明双端时钟偏移量（`clockOffsetMs`）
- 列出用于匹配的连接事件（连接句柄、对端地址、双端时间戳）

如果 `timeSync.method` 为 `"none"`，说明未找到共享连接事件，时间关联仅为近似。

##### 收端分析
展示 `receiver` 的扫描配置和广播报告：

- **APCF 过滤器配置**：如果 `apcfEnabled` 为 true，描述过滤器设置（特征选择、RSSI 阈值、投递模式、过滤逻辑）
- **扫描启停时间线**：展示扫描开始和停止的时间
- **广播报告**：总数量、唯一的对端地址、首次/末次报告时间
- **间隙分析**：突出显示连续报告之间超过 5 秒的间隔

如果没有收到报告（`totalCount === 0`），诊断原因：
- 广播期间是否启用了扫描？
- APCF 过滤器是否匹配发端的广播数据？
- 是否启动了扫描？

##### 发端分析
用表格展示 `transmitter.advertisingConfiguration` 的发现：

- **广播数据**：列出所有 LE_Set_Extended_Advertising_Data 命令，包含 handle、操作类型、AD 结构
- **扫描响应数据**：列出所有 LE_Set_Extended_Scan_Response_Data 命令
- **启停事件**：展示广播启用和停止的时间线
- **时间信息**：首次广播数据时间、启用时间、停止时间

标记以下问题：
- 设置了广播数据但从未启用广播
- 启用后很快停止
- 完全没有发送广播数据

##### 跨设备关联
展示 `correlation.dataMatch` 的匹配结果：
- 每个匹配项：发端发送了什么、收端收到了什么、匹配方式、时间延迟
- 突出 `timingGaps`
- 标记未匹配的数据

##### 诊断总结
展示 `diagnosis` 部分：
- 总体评估（`summary`）
- 严重问题（`issues`）
- 警告信息（`warnings`）
- 提供可操作的建议

##### 软总线 (SoftBus) 分析
如果 JSON 中包含 `softbus` 字段（非 null），展示软总线业务分析：

- **概览**：软总线 packet 总数、时间范围、唯一对端地址
- **业务类型分布**：用表格展示 `subTypeDistribution`，列出每种子业务类型（组网心跳、Burst广播、分布式发现、靠近发现、虚连接、HMS NearBy、扫描发现、碰一碰、事件广播）的数量
- **收发对比**（双端模式）：对比收端和发端的软总线 packet 分布
- **详细列表**：选择有代表性的 packet 展示（索引、时间、业务类型、对端地址、RSSI）

如果无软总线数据（`softbus` 为 null），可跳过此部分。

### 第三步：向用户呈现结果

- 用表格展示结构化数据（AD 结构、时间事件、过滤器配置）
- 引用 JSON 中的 packet index 编号，方便用户在 HCI 日志查看器中交叉查看
- 包含十六进制值、BLE 地址、RSSI 值、opcode 名称等具体信息
- 使用简体中文撰写分析

## 诊断逻辑参考

**发端：**
1. 设备是否发送了广播数据？→ 检查 opcode 0x2037/0x2038
2. 广播是否启用？→ 检查 opcode 0x2025 的启用标志
3. 广播何时停止？→ 检查 0x2025 的停止标志

**收端：**
1. 是否收到广播报告？→ 检查 LE Meta subevent 0x0D
2. 如果没收到，扫描是否启用？→ 检查扫描启用 opcode（0x200B、0x2031、厂商自定义）
3. 扫描过滤器是否配置？→ 检查 APCF 命令（0xFD57）
4. 过滤器是否匹配发端数据？→ 交叉对比过滤条件与广播数据

**单端日志的收端分析 — 区分"对端停发"与"收端丢失"：**

当收端日志中出现某个对端地址突然不再上报时，不能直接认定为收端问题。必须按以下步骤排查：

1. **检查 RSSI 趋势**：提取该地址消失前最后 N 条上报的 RSSI 值
   - RSSI 逐渐衰减 → 对端离开射频范围（距离/遮挡）
   - RSSI 无衰减甚至增强 → 对端突然停发，或收端过滤/扫描中断
2. **检查消失后是否还有其他类型上报**：查看该地址在分布式发现消失后，是否还有厂商数据、组网心跳等其他类型的广播上报
   - 全部类型都消失 → 对端停止了所有广播（最可能是对端停发）
   - 仅特定类型消失 → 收端 APCF 过滤器变更导致该类型被过滤
3. **检查消失的地址数量和模式**：
   - 多个地址在同一时刻集体消失 → 收端扫描中断或 APCF 大规模重配置
   - 地址在不同时间逐个消失，且消失后永久不再出现 → 对端逐一停发
4. **检查 APCF 过滤器时间线**：交叉对比地址消失时间与 APCF 过滤器操作时间
   - 消失时间与 APCF 操作高度吻合 → 收端过滤变更导致
   - 消失时间与 APCF 操作无明显关联 → 对端行为变化

**最终判断**：如果数据指向"对端停发"，必须向用户明确说明这是**基于单端日志的推断**，建议用双端日志做最终确认。

**特定时间段深度分析：**

当用户询问某个具体时间点的问题（如"15:48:07 收不到广播"）时，脚本输出的 JSON 已包含全量数据，需要在此基础上做时间窗口过滤。使用以下 node 内联脚本模式从 JSON 中提取特定时段的详情：

```bash
# 从脚本输出中过滤特定时间窗口的分布式发现广播
node <skill-dir>/scripts/ble-diagnose.js <日志文件> | node -e "
const c=[];process.stdin.on('data',d=>c.push(d));
process.stdin.on('end',()=>{
  const r=JSON.parse(Buffer.concat(c).toString());
  // 示例：过滤15:48前后的分布式发现广播
  const disc=r.softbus.details.filter(d=>d.softbusType==='分布式发现');
  const around=disc.filter(d=>d.time>='2026-05-27 15:47:00' && d.time<='2026-05-27 15:49:00');
  // 按地址统计
  const byAddr={};
  around.forEach(d=>{byAddr[d.peerAddress]=(byAddr[d.peerAddress]||0)+1;});
  console.log('时间窗口内分布式发现:', around.length, '条');
  console.log('地址分布:', JSON.stringify(byAddr));
  // 按秒统计
  const bySec={};
  around.forEach(d=>{const s=d.time?.substring(11,19)||'?';bySec[s]=(bySec[s]||0)+1;});
  console.log('每秒统计:', JSON.stringify(bySec));
});"
```

可按需修改过滤条件：
- 按业务类型过滤：`d.softbusType === '组网心跳'`
- 按地址过滤：`d.peerAddress === '6A:83:03:20:86:37'`
- 按时间范围过滤：调整 `d.time` 的比较范围
- 查看 APCF 过滤器时间线：`r.receiver.scanConfiguration.filters.filter(f=>f.time>='...' && f.time<='...')`
- 查看接收间隙：`r.receiver.advertisingReports.gaps.filter(g=>...)`

**时间同步：**
- 通过对端地址匹配双端的 LE_Connection_Complete（subevent 0x01）或 LE_Enhanced_Connection_Complete（subevent 0x0A）事件
- 从时间戳差异计算时钟偏移

## 内置脚本

`scripts/` 目录包含以下自包含文件（无外部依赖，仅需 Node.js）：

| 文件 | 用途 |
|------|------|
| `ble-diagnose.js` | 主分析脚本 — 运行此文件 |
| `hci-analyzer.js` | HCI 日志加载、过滤和 packet 详情 API |
| `hci-decoder.js` | HCI 协议解码器（命令、事件、ACL、SCO） |
| `btsnoop-parser.js` | BTSnoop 二进制日志解析器 |
| `hcidump-parser.js` | hcidump 文本日志解析器 |

所有脚本使用 ES module 语法。需要 Node.js 14+，且运行目录下需要有 `"type": "module"` 的 package.json（已包含在 scripts/ 目录中）。整个 scripts 目录可以直接复制到其他路径独立使用。

## 参考文档

如需了解封装接口的详细用法、数据结构定义或扩展开发指南，阅读 `references/api.md`。
