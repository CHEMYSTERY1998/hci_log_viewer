# 封装接口使用说明

本文档说明 skill 内置脚本提供的编程接口，供二次开发或扩展诊断逻辑时参考。

## 目录

1. [hci-analyzer.js — HCI 日志分析 API](#hcianalyzerjs)
2. [ble-diagnose.js — 诊断脚本 CLI 接口](#blediagnosejs)
3. [数据结构说明](#数据结构说明)
4. [扩展指南](#扩展指南)

---

## hci-analyzer.js

核心分析模块，提供日志加载、过滤和详情提取功能。无 DOM 依赖，可在 Node.js 和浏览器中使用。

### 导入方式

```js
import {
  loadHCI, loadHCIFromFile,
  filterScan, filterAdvertise, filterAdvReport, filterPackets, filterSoftbus,
  getPacketDetail, packetsToJSON,
  SCAN_OPCODES, ADV_OPCODES, ADV_REPORT_SUBEVENT,
  SOFTBUS_SERVICE_DATA_UUID, SOFTBUS_COMPANY_ID, SOFTBUS_SERVICE_UUID, SOFTBUS_SUB_TYPES
} from './hci-analyzer.js';
```

### 常量

| 常量 | 类型 | 说明 |
|------|------|------|
| `SCAN_OPCODES` | `number[]` | 扫描相关 opcode 列表（13 个），包含标准扫描和厂商自定义扫描命令 |
| `ADV_OPCODES` | `number[]` | 广播数据 opcode 列表：`[0x2037, 0x2038]` |
| `ADV_REPORT_SUBEVENT` | `number` | 扩展广播上报子事件码：`0x0D` |
| `SOFTBUS_SERVICE_DATA_UUID` | `number` | 软总线 Service Data UUID：`0xFDEE` |
| `SOFTBUS_COMPANY_ID` | `number` | 软总线 Manufacturer Data Company ID：`0x027D` |
| `SOFTBUS_SERVICE_UUID` | `number` | 软总线 Service UUID：`0xFE35` |
| `SOFTBUS_SUB_TYPES` | `Object` | 软总线子业务类型映射表，键为 `'0xXXXX'` 格式 |

### 函数

#### `loadHCI(data, fileName?)`

解析原始数据为已解码的 HCI packet 数组。

```js
// Node.js 从文件加载
import { readFileSync } from 'fs';
const buffer = readFileSync('hci.log');
const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
const { packets, format } = loadHCI(arrayBuffer, 'hci.log');

// 从文本加载（hcidump 格式）
const text = readFileSync('hci.txt', 'utf-8');
const { packets, format } = loadHCI(text, 'hci.txt');
```

| 参数 | 类型 | 说明 |
|------|------|------|
| `data` | `ArrayBuffer \| string` | 原始文件内容，自动识别 btsnoop/hcidump 格式 |
| `fileName` | `string?` | 可选，附加到每个 packet 的 `fileName` 字段 |

**返回值：** `{ packets: Packet[], format: string }`

- `packets` — 已解码的 packet 数组（自动分配 index、调用 decodePacket）
- `format` — `'btsnoop'` 或 `'hcidump'`

**异常：** 无法识别格式时抛出 `Error('无法识别的日志格式')`

---

#### `loadHCIFromFile(file)`

从浏览器 File 对象异步加载（仅浏览器环境可用）。

```js
const { packets } = await loadHCIFromFile(fileInput.files[0]);
```

---

#### `filterScan(packets)`

过滤出扫描相关的 packet。

```js
const scanPkts = filterScan(packets);
// 返回 opcode 在 SCAN_OPCODES 中的 packet
```

---

#### `filterAdvertise(packets)`

过滤出广播数据相关的 packet（opcode 0x2037 或 0x2038）。

```js
const advPkts = filterAdvertise(packets);
```

---

#### `filterAdvReport(packets)`

过滤出扩展广播上报（LE Meta subevent 0x0D）。

```js
const reports = filterAdvReport(packets);
```

---

#### `filterSoftbus(packets)`

过滤出包含软总线 (SoftBus) AD 结构的 packet。匹配条件：Service Data UUID 0xFDEE、Manufacturer Data Company ID 0x027D、Service UUID 0xFE35。

```js
const softbusPkts = filterSoftbus(packets);
// 每个 packet 的 decoded.parameters._softbusType 包含业务类型名称
```

---

#### `filterPackets(packets, opts)`

通用多条件过滤。

```js
const results = filterPackets(packets, {
  type: 'Event',            // 可选：'Command' | 'Event' | 'ACL' | 'SCO'
  direction: 'Receive',     // 可选：'Send' | 'Receive'
  opcodes: [0x2037, 0x2038],// 可选：按 opcode 列表过滤
  subeventCode: 0x0D,       // 可选：按 LE Meta 子事件码过滤
  search: 'APCF',           // 可选：正则搜索（自动忽略空格）
});
```

| opts 字段 | 类型 | 说明 |
|-----------|------|------|
| `type` | `string?` | packet 类型 |
| `direction` | `string?` | 传输方向 |
| `opcodes` | `number[]?` | opcode 列表 |
| `subeventCode` | `number?` | LE Meta 子事件码 |
| `search` | `string?` | 搜索关键词（支持正则，自动转义，匹配时忽略空格） |

---

#### `getPacketDetail(pkt)`

获取单个 packet 的结构化详情（纯数据，可 JSON 序列化）。

```js
const detail = getPacketDetail(packets[0]);
console.log(detail.opcode);    // 0x2037
console.log(detail.fields);    // [{ name, value, raw }, ...]
```

**返回值结构：**

```js
{
  index,           // number — 序号（1-based）
  relativeTime,    // string — 相对时间 "1.500000"
  absTime,         // string | null — 绝对时间 "2026-05-20 14:30:00.123456"
  type,            // 'Command' | 'Event' | 'ACL' | 'SCO'
  direction,       // 'Send' | 'Receive'
  length,          // number — 字节数
  fileName,        // string | null
  name,            // string — 解码名称，如 "LE_Set_Extended_Advertising_Data"
  summary,         // string — 摘要行
  opcode,          // number | undefined — 16-bit opcode
  ogf,             // number | undefined — OGF 字段
  ocf,             // number | undefined — OCF 字段
  eventCode,       // number | undefined — 事件码
  subeventCode,    // number | undefined — LE Meta 子事件码
  parameters,      // Object — 命名参数键值对
  fields,          // Array<{ name, value, raw }> — 详细协议字段
  rawHex           // string — 空格分隔的十六进制原始数据
}
```

---

#### `packetsToJSON(packets)`

将 packet 数组转为可序列化的 JSON 数组（对每个 packet 调用 getPacketDetail）。

```js
const json = packetsToJSON(filterAdvReport(packets));
JSON.stringify(json); // 可直接序列化
```

---

## ble-diagnose.js

主诊断脚本，CLI 工具，输出结构化 JSON 报告。

### CLI 用法

```bash
# 单文件分析
node ble-diagnose.js [--config config.json] <日志文件>

# 双文件分析
node ble-diagnose.js [--config config.json] <日志文件1> <日志文件2>
```

| 参数 | 说明 |
|------|------|
| `--config` | 可选，业务格式配置文件路径 |
| 文件路径 | 1个文件=单文件模式，2个文件=双文件模式（顺序无关，自动识别收端/发端） |

**退出码：** 0=成功，1=参数错误，2=解析错误

### 单文件模式 JSON 输出结构

当只提供一个文件时，`mode` 为 `"single"`：

```js
{
  mode: "single",
  role: "receiver" | "transmitter" | "dual" | "unknown",  // 设备角色
  roleEvidence: string,       // 评分依据
  hasReceiverBehavior: boolean,   // 是否包含收端行为（扫描、接收广播上报）
  hasTransmitterBehavior: boolean, // 是否包含发端行为（发送广播数据）
  fileInfo: { path, packetCount, format, timeRange: { start, end, durationMs } },
  connectionEvents: [{ index, time, relativeTime, timestamp, handle, peerAddress, role }],
  receiver: { ... } | null,  // 收端分析（同双文件模式的 receiver 结构）
  transmitter: { ... } | null, // 发端分析（同双文件模式的 transmitter 结构）
  correlation: { ... },       // 自关联匹配
  businessIdentifiers: { configFile, detectedFormats },
  softbus: { ... } | null,    // 软总线分析（结构同双文件模式）
  diagnosis: {
    summary: string,
    issues: string[],
    warnings: string[]
  }
}
```

### 双文件模式 JSON 输出结构

```js
{
  mode: "dual",
  version: 1,
  files: {
    fileA: { path, packetCount, format, timeRange: { start, end, durationMs } },
    fileB: { ... }
  },
  roleAssignment: {
    receiver: "fileA" | "fileB",   // 收端
    transmitter: "fileA" | "fileB", // 发端
    confidence: "high" | "low",
    evidence: "评分依据文字说明"
  },
  timeSync: {
    method: "connection_event_match" | "none" | "no_matching_address",
    clockOffsetMs: number | null,  // 双端时钟偏移（毫秒）
    connections: [{
      handle, peerAddress, receiverTime, transmitterTime, deltaMs
    }]
  },
  receiver: {
    scanConfiguration: {
      apcfEnabled: boolean,
      filters: [{ index, time, opcode, summary, parameters }],
      scanEnableEvents: [{ index, time, opcode, name, enabled }],
      scanParameters: [{ index, time, opcode, name, summary }]
    },
    advertisingReports: {
      totalCount: number,
      uniqueAddresses: string[],
      reports: [{ index, time, peerAddress, subeventCode, adStructures, rssi, rawHex }],
      firstReportTime: string | null,
      lastReportTime: string | null,
      gaps: [{ afterIndex, beforeIndex, gapMs, from, to }]  // > 5秒的间隔
    }
  },
  transmitter: {
    advertisingConfiguration: {
      advertisingData: [{ index, time, opcode, handle, operation, adStructures, rawDataHex }],
      scanResponseData: [{ ... }],
      advertisingEnableEvents: [{ index, time, opcode, name, enabled }]
    },
    firstAdvDataTime: string | null,
    advEnableTime: string | null,
    advDisableTime: string | null
  },
  correlation: {
    dataMatch: [{ matchMethod, matchValue, transmitterIndices, receiverIndices }],
    timingGaps: [{ description, type }],
    unmatchedTransmitterData: [{ index, time, opcode }],
    unmatchedReceiverReports: [{ index, time, peerAddress }]
  },
  businessIdentifiers: {
    configFile: string | null,
    detectedFormats: [{ method, value, count }]  // Service UUID / Manufacturer Data
  },
  softbus: {                          // 软总线分析（无软总线数据时为 null）
    totalCount: number,               // 软总线 packet 总数
    uniqueAddresses: string[],        // 唯一对端地址
    firstTime: string | null,
    lastTime: string | null,
    subTypeDistribution: Object,      // { "组网心跳": 50, "Burst广播": 30, ... }
    details: [{
      index, time, relativeTime, type, direction, name, summary,
      softbusType: string | null,     // 子业务类型名称
      peerAddress: string,
      adStructures: [{ type, value, raw }],
      rssi: string | null
    }]
  },
  diagnosis: {
    summary: string,     // 总体评估
    issues: string[],    // 严重问题列表
    warnings: string[]   // 警告列表
  }
}
```

---

## 数据结构说明

### Packet 对象

每个 packet 由解析器生成，经 `decodePacket()` 填充解码信息：

```js
{
  index: number,           // 1-based 序号
  timestamp: number,       // Unix 时间戳（毫秒）
  absTime: string,         // "YYYY-MM-DD HH:MM:SS.mmmuuu"
  relativeTime: string,    // 相对首包的秒数 "X.XXXXXX"
  type: string,            // "Command" | "Event" | "ACL" | "SCO"
  direction: string,       // "Send" | "Receive"
  length: number,          // rawData 字节数
  rawData: Uint8Array,     // 原始 HCI 数据
  fileName: string,        // 来源文件名
  summary: string,         // 解码后的摘要行
  decoded: {
    name: string,          // 命令/事件名称
    opcode: number,        // Command: 16-bit opcode
    ogf: number,           // OGF 字段
    ocf: number,           // OCF 字段
    eventCode: number,     // Event: 事件码
    subeventCode: number,  // LE Meta: 子事件码
    parameters: Object,    // 命名参数 { "BD_ADDR": "...", "Connection Handle": "..." }
    fields: Field[],       // 详细字段列表
    rawHex: string         // 空格分隔的十六进制
  }
}
```

### Field 对象

decoded.fields 中每个元素：

```js
{
  name: string,    // 字段名，如 "Opcode"、"RSSI [0]"、"AD: Complete Local Name"
  value: any,      // 解码值（字符串或数字）
  raw: string|null // 原始字节十六进制，如 "03 0C"
}
```

AD 结构的字段名以 `AD:` 开头，如 `"AD: Service Data (16-bit UUID)"`。

### 关键 opcode 对照表

| Opcode | 名称 | 说明 |
|--------|------|------|
| `0x2005` | LE_Set_Advertising_Parameters | 传统广播参数设置 |
| `0x2007` | LE_Set_Advertising_Data | 传统广播数据 |
| `0x2009` | LE_Set_Advertise_Enable | 传统广播启用 |
| `0x200A` | LE_Set_Scan_Parameters | 扫描参数设置 |
| `0x200B` | LE_Set_Scan_Enable | 扫描启用 |
| `0x2021` | LE_Set_Extended_Advertising_Parameters | 扩展广播参数 |
| `0x2025` | LE_Set_Extended_Advertising_Enable | 扩展广播启用 |
| `0x2030` | LE_Set_Extended_Scan_Parameters | 扩展扫描参数 |
| `0x2031` | LE_Set_Extended_Scan_Enable | 扩展扫描启用 |
| `0x2037` | LE_Set_Extended_Advertising_Data | 扩展广播数据 |
| `0x2038` | LE_Set_Extended_Scan_Response_Data | 扩展扫描响应数据 |
| `0xFD57` | LE_APCF_Command | APCF 过滤器命令 |
| `0xFC67` | LE_Write_Scan_Parameters | 厂商自定义扫描参数（Broadcom） |

### LE Meta 子事件码

| 子事件码 | 名称 | 说明 |
|----------|------|------|
| `0x01` | LE_Connection_Complete | 连接建立完成 |
| `0x02` | LE_Advertising_Report | 传统广播上报 |
| `0x03` | LE_Connection_Update_Complete | 连接参数更新 |
| `0x04` | LE_Read_Remote_Features_Complete | 远端特性读取 |
| `0x07` | LE_Data_Length_Change | 数据长度变化 |
| `0x0A` | LE_Enhanced_Connection_Complete | 增强连接完成 |
| `0x0C` | LE_PHY_Update_Complete | PHY 更新完成 |
| `0x0D` | LE_Extended_Advertising_Report | 扩展广播上报 |

### APCF 子命令码

| 子命令 | 名称 | 说明 |
|--------|------|------|
| `0x00` | APCF_Enable | 启用/禁用 APCF |
| `0x01` | APCF_Set_Filtering_Parameters | 设置过滤参数（特征选择、RSSI 阈值、投递模式） |
| `0x02` | APCF_Broadcaster_Address | 广播者地址过滤 |
| `0x03` | APCF_Service_UUID | Service UUID 过滤 |
| `0x04` | APCF_Solicitation_UUID | Solicitation UUID 过滤 |
| `0x05` | APCF_Local_Name | 本地名称过滤 |
| `0x06` | APCF_Manufacturer_Data | 厂商数据过滤 |
| `0x07` | APCF_Service_Data | Service Data 过滤 |
| `0x08` | APCF_Transport_Discovery_Service | TDS 过滤 |
| `0x09` | APCF_AD_Type_Filter | AD Type 过滤 |

### 软总线 (SoftBus) 子业务类型

当 Service Data UUID 为 `0xFDEE` 时，后续 2 字节为子业务类型：

| 代码 | 名称 |
|------|------|
| `0x0605` | 组网心跳 |
| `0x0620` | Burst广播 |
| `0x0405` | 分布式发现 |
| `0x0101` | 靠近发现 |
| `0x0102` | 虚连接 |
| `0x0103` | HMS NearBy |
| `0x0104` | 扫描发现 |
| `0x0105` | 分布式发现 |
| `0x0106` | 碰一碰 |
| `0x0015` | 事件广播 |

识别规则：
- Service Data (AD type `0x16`)：UUID `0xFDEE`
- Manufacturer Data (AD type `0xFF`)：Company ID `0x027D`
- Service UUID (AD type `0x03`)：`0xFE35`

---

## 扩展指南

### 添加业务特定的广播格式

创建一个 JSON 配置文件，定义业务广播格式：

```json
{
  "version": 1,
  "formats": [
    {
      "name": "我的产品广播 v2",
      "matchMethod": "service_data",
      "serviceUUID": "0xFDEE",
      "fields": [
        { "offset": 0, "length": 1, "name": "帧类型" },
        { "offset": 1, "length": 1, "name": "版本号" },
        { "offset": 2, "length": 4, "name": "时间戳", "encoding": "uint32_le" },
        { "offset": 6, "length": 4, "name": "设备ID", "encoding": "hex" }
      ]
    }
  ]
}
```

支持三种匹配方式：

| matchMethod | 必填字段 | 说明 |
|-------------|----------|------|
| `service_data` | `serviceUUID` | 匹配 Service Data 中的 UUID |
| `service_uuid` | `serviceUUID` | 匹配完整 Service UUID 列表 |
| `manufacturer_data` | `companyID` | 匹配 Manufacturer Data 的 Company ID |

### 在 Node.js 中独立使用分析 API

```js
import { readFileSync } from 'fs';
import { loadHCI, filterAdvReport, getPacketDetail } from './scripts/hci-analyzer.js';

// 1. 加载日志
const buffer = readFileSync('hci.log');
const ab = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
const { packets } = loadHCI(ab);

// 2. 过滤广播上报
const reports = filterAdvReport(packets);
console.log(`收到 ${reports.length} 个广播上报`);

// 3. 提取详情
reports.forEach(pkt => {
  const detail = getPacketDetail(pkt);
  console.log(`#${detail.index} ${detail.absTime} ${detail.parameters['Peer Address']} RSSI: ${detail.fields.find(f => f.name.includes('RSSI'))?.value}`);
});
```

### 在浏览器中使用

```html
<script type="module">
import { loadHCIFromFile, filterScan } from './scripts/hci-analyzer.js';

fileInput.addEventListener('change', async (e) => {
  const { packets } = await loadHCIFromFile(e.target.files[0]);
  const scanPkts = filterScan(packets);
  console.log('扫描相关 packet:', scanPkts.length);
});
</script>
```
