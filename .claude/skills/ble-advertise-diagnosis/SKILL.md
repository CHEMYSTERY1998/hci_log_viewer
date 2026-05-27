---
name: ble-advertise-diagnosis
description: >
  诊断 BLE（低功耗蓝牙）广播通信问题，通过分析两个设备的 HCI 日志文件（收端和发端）。
  当用户提到 BLE 广播问题、蓝牙广播调试、扫描过滤器调试、广播数据未收到、HCI 日志分析、
  或者需要诊断为什么一个 BLE 设备收不到另一个设备的广播时，使用此 skill。
  也适用于用户提供了两个 HCI/BTSnoop 日志文件并要求分析 BLE 通信的场景，
  即使用户没有明确提到"广播"或"诊断"。支持 BTSnoop (.log) 和 hcidump 文本格式。
---

# BLE 广播诊断

通过分析两个 BLE 设备的 HCI 日志，诊断广播通信问题。

## 工作原理

使用内置的 Node.js 分析脚本：
1. 解析两个 HCI 日志文件（BTSnoop 或 hcidump 格式）
2. 自动识别哪个是收端、哪个是发端
3. 执行结构化诊断分析
4. 输出 JSON 报告供解读

## 执行步骤

### 第一步：运行分析脚本

支持单文件和双文件两种模式：

```bash
# 单文件分析（分析该设备的收发行为）
node <skill-dir>/scripts/ble-diagnose.js "<日志文件>"

# 双文件分析（自动识别收端/发端，进行跨设备关联）
node <skill-dir>/scripts/ble-diagnose.js "<日志文件1>" "<日志文件2>"
```

- 单文件模式：分析该设备的收端行为（扫描配置、广播上报）和发端行为（广播数据、启停时间），并进行自关联匹配
- 双文件模式：文件顺序不影响结果，脚本会自动识别角色

需要 Node.js 14+ 支持 ES module。

如果脚本执行失败：
- 确认文件是有效的 BTSnoop 或 hcidump 格式
- 确认文件未损坏或为空
- 向用户报告错误信息

### 第二步：解读 JSON 输出

#### 判断分析模式

检查 JSON 中的 `mode` 字段：
- `"single"` — 单文件分析模式
- `"dual"` — 双文件分析模式

#### 单文件模式解读

单文件模式下，JSON 包含：

- `role`：设备角色 — `"receiver"`（仅收端）、`"transmitter"`（仅发端）、`"dual"`（同时收发）、`"unknown"`
- `hasReceiverBehavior` / `hasTransmitterBehavior`：是否包含收端/发端行为
- `receiver`：收端分析（如果 `hasReceiverBehavior` 为 true），包含 APCF 配置、扫描启停、广播上报、间隙分析
- `transmitter`：发端分析（如果 `hasTransmitterBehavior` 为 true），包含广播数据、扫描响应数据、启停时间线
- `correlation`：自关联匹配（如果设备同时收发，匹配自身发送和接收的数据）
- `connectionEvents`：连接建立事件（用于后续手动对齐双端时间）
- `diagnosis`：诊断总结，issues 为严重问题，warnings 为警告

呈现时：
1. 说明设备的角色（收端/发端/同时收发）
2. 如果有收端行为，展示扫描配置和收到的广播报告（地址、RSSI、AD 结构、时间间隙）
3. 如果有发端行为，展示广播数据内容和启停时间
4. 如果同时收发，展示自关联匹配结果
5. 给出诊断结论和建议

#### 双文件模式解读

##### 角色识别
说明哪个文件是收端、哪个是发端，引用 `roleAssignment.evidence` 中的证据。评分规则：Extended Advertising Report 和 APCF/扫描命令得分归入收端；广播数据和广播启用命令得分归入发端。

#### 时间同步
如果 `timeSync.connections` 有数据：
- 说明双端时钟偏移量（`clockOffsetMs`）
- 列出用于匹配的连接事件（连接句柄、对端地址、双端时间戳）

如果 `timeSync.method` 为 `"none"`，说明未找到共享连接事件，时间关联仅为近似。

#### 发端分析
用表格展示 `transmitter.advertisingConfiguration` 的发现：

- **广播数据**：列出所有 LE_Set_Extended_Advertising_Data 命令，包含 handle、操作类型、AD 结构
- **扫描响应数据**：列出所有 LE_Set_Extended_Scan_Response_Data 命令
- **启停事件**：展示广播启用和停止的时间线
- **时间信息**：首次广播数据时间、启用时间、停止时间

标记以下问题：
- 设置了广播数据但从未启用广播
- 启用后很快停止
- 完全没有发送广播数据

#### 收端分析
展示扫描配置和接收到的广播报告：

- **APCF 过滤器配置**：如果 `apcfEnabled` 为 true，描述过滤器设置（特征选择、RSSI 阈值、投递模式、过滤逻辑）
- **扫描启停时间线**：展示扫描开始和停止的时间
- **广播报告**：总数量、唯一的对端地址、首次/末次报告时间
- **间隙分析**：突出显示连续报告之间超过 5 秒的间隔

如果没有收到报告（`totalCount === 0`），诊断原因：
- 广播期间是否启用了扫描？
- APCF 过滤器是否匹配发端的广播数据？
- 是否启动了扫描？

#### 跨设备关联
展示 `correlation.dataMatch` 的匹配结果：
- 每个匹配项：发端发送了什么、收端收到了什么、匹配方式（原始数据或业务标识）、时间延迟
- 突出 `timingGaps`
- 标记未匹配的数据：发端数据从未被收到，或收端报告找不到对应的发端数据

#### 诊断总结
展示 `diagnosis` 部分：
- 总体评估（`summary`）
- 严重问题（`issues`）
- 警告信息（`warnings`）
- 提供可操作的建议

### 第三步：向用户呈现结果

- 用表格展示结构化数据（AD 结构、时间事件、过滤器配置）
- 引用 JSON 中的 packet index 编号，方便用户在 HCI 日志查看器中交叉查看
- 包含十六进制值、BLE 地址、RSSI 值、opcode 名称等具体信息
- 使用简体中文撰写分析

## 诊断逻辑参考

脚本使用以下诊断决策树：

**发端：**
1. 设备是否发送了广播数据？→ 检查 opcode 0x2037/0x2038
2. 广播是否启用？→ 检查 opcode 0x2025 的启用标志
3. 广播何时停止？→ 检查 0x2025 的停止标志

**收端：**
1. 是否收到广播报告？→ 检查 LE Meta subevent 0x0D
2. 如果没收到，扫描是否启用？→ 检查扫描启用 opcode（0x200B、0x2031、厂商自定义）
3. 扫描过滤器是否配置？→ 检查 APCF 命令（0xFD57）
4. 过滤器是否匹配发端数据？→ 交叉对比过滤条件与广播数据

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

如需了解封装接口的详细用法、数据结构定义或扩展开发指南，阅读 `references/api.md`，内容包括：

- `hci-analyzer.js` 全部导出函数的参数和返回值说明
- `ble-diagnose.js` CLI 接口和 JSON 输出结构
- Packet、Field 等核心数据结构说明
- 关键 opcode 和 LE Meta 子事件码对照表
- APCF 子命令码对照表
- 业务格式扩展指南（配置文件格式）
- Node.js 和浏览器中的独立使用示例
