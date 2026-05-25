# HCI Log Viewer 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个纯静态多文件网站，用于读取和解析蓝牙 HCI BTSnoop/hcidump 日志文件。

**Architecture:** 纯 HTML + CSS + JavaScript (ES Module) 静态网站。BTSnoop 解析器读取二进制 ArrayBuffer，hcidump 解析器读取文本。HCI 解码器将原始字节转为可读信息。渲染器生成表格视图和详情面板。所有模块通过 ES Module 导入导出交互。

**Tech Stack:** HTML5, CSS3, JavaScript (ES Module), 无外部依赖

---

## 文件结构

| 文件 | 职责 |
|------|------|
| `index.html` | 主页面，HTML 结构 |
| `css/style.css` | 所有样式 |
| `js/btsnoop-parser.js` | BTSnoop 二进制格式解析 → `Packet[]` |
| `js/hcidump-parser.js` | hcidump 文本格式解析 → `Packet[]` |
| `js/hci-decoder.js` | HCI Opcode/Event 解码，生成摘要和字段详情 |
| `js/renderer.js` | 渲染表格、详情面板、过滤 |
| `js/exporter.js` | 导出 JSON/CSV |
| `js/app.js` | 入口，初始化和事件绑定 |

**统一 Packet 接口**（所有解析器输出此格式）:

```typescript
interface Packet {
  index: number           // 序号（从 1 开始）
  timestamp: number       // 毫秒时间戳（Unix epoch）
  relativeTime: string    // 相对时间字符串（如 "0.001"）
  type: "Command"|"Event"|"ACL"|"SCO"
  direction: "Send"|"Receive"
  length: number          // 原始数据长度（不含 H4 帧头）
  rawData: Uint8Array     // 原始字节数据（不含 H4 帧头）
  summary: string         // 由 hci-decoder 填充
  decoded: {
    name: string
    opcode?: number       // Command 专用
    eventCode?: number    // Event 专用
    ogf?: number          // Command 专用
    ocf?: number          // Command 专用
    parameters: Record<string, any>
    rawHex: string
  }
}
```

---

### Task 1: 项目脚手架 — index.html 和 CSS

**Files:**
- Create: `index.html`
- Create: `css/style.css`

- [ ] **Step 1: 创建 index.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>HCI Log Viewer</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <header id="toolbar">
    <h1>HCI Log Viewer</h1>
    <div id="file-controls">
      <label id="upload-label" for="file-input">选择日志文件</label>
      <input type="file" id="file-input" accept=".log,.txt,.btsnoop">
    </div>
    <div id="export-controls" class="hidden">
      <button id="btn-export-json">导出 JSON</button>
      <button id="btn-export-csv">导出 CSV</button>
    </div>
  </header>

  <section id="drop-zone">
    <p>拖拽 HCI 日志文件到此处</p>
    <p class="hint">支持 BTSnoop (.log) 和 hcidump 文本格式</p>
  </section>

  <section id="filter-bar" class="hidden">
    <select id="filter-type">
      <option value="">所有类型</option>
      <option value="Command">Command</option>
      <option value="Event">Event</option>
      <option value="ACL">ACL</option>
      <option value="SCO">SCO</option>
    </select>
    <select id="filter-direction">
      <option value="">所有方向</option>
      <option value="Send">Send</option>
      <option value="Receive">Receive</option>
    </select>
    <input type="text" id="filter-search" placeholder="搜索 Opcode / 事件名 / Hex 数据...">
    <span id="packet-count"></span>
  </section>

  <section id="table-container" class="hidden">
    <table id="packet-table">
      <thead>
        <tr>
          <th class="col-index">#</th>
          <th class="col-time">时间</th>
          <th class="col-type">类型</th>
          <th class="col-dir">方向</th>
          <th class="col-len">长度</th>
          <th class="col-summary">摘要</th>
        </tr>
      </thead>
      <tbody id="packet-tbody"></tbody>
    </table>
  </section>

  <section id="detail-panel" class="hidden">
    <div id="detail-content"></div>
  </section>

  <script type="module" src="js/app.js"></script>
</body>
</html>
```

- [ ] **Step 2: 创建 css/style.css**

```css
*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

:root {
  --bg: #1e1e2e;
  --surface: #2a2a3e;
  --border: #3a3a50;
  --text: #cdd6f4;
  --text-dim: #7f849c;
  --accent: #89b4fa;
  --cmd-color: #a6e3a1;
  --evt-color: #f9e2af;
  --acl-color: #89b4fa;
  --sco-color: #f5c2e7;
  --send-bg: rgba(166, 227, 161, 0.08);
  --recv-bg: rgba(249, 226, 175, 0.08);
}

body {
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  background: var(--bg);
  color: var(--text);
  font-size: 13px;
  min-height: 100vh;
}

.hidden { display: none !important; }

/* Header / Toolbar */
#toolbar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 20px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}

#toolbar h1 {
  font-size: 16px;
  color: var(--accent);
  white-space: nowrap;
}

#file-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

#file-input {
  display: none;
}

#upload-label {
  padding: 6px 14px;
  background: var(--accent);
  color: var(--bg);
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
}

#upload-label:hover {
  opacity: 0.85;
}

#export-controls {
  margin-left: auto;
  display: flex;
  gap: 8px;
}

#export-controls button {
  padding: 6px 12px;
  background: var(--surface);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  font-family: inherit;
}

#export-controls button:hover {
  border-color: var(--accent);
  color: var(--accent);
}

/* Drop Zone */
#drop-zone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: calc(100vh - 50px);
  border: 2px dashed var(--border);
  margin: 20px;
  border-radius: 8px;
  color: var(--text-dim);
  font-size: 18px;
  transition: border-color 0.2s;
}

#drop-zone.drag-over {
  border-color: var(--accent);
  background: rgba(137, 180, 250, 0.05);
}

#drop-zone .hint {
  font-size: 13px;
  margin-top: 8px;
  color: var(--text-dim);
  opacity: 0.7;
}

/* Filter Bar */
#filter-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 20px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}

#filter-bar select,
#filter-bar input {
  padding: 5px 10px;
  background: var(--bg);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 4px;
  font-family: inherit;
  font-size: 12px;
}

#filter-bar input {
  flex: 1;
  min-width: 200px;
}

#packet-count {
  color: var(--text-dim);
  font-size: 12px;
  white-space: nowrap;
}

/* Table */
#table-container {
  flex: 1;
  overflow: auto;
  padding: 0 20px;
}

#packet-table {
  width: 100%;
  border-collapse: collapse;
}

#packet-table thead {
  position: sticky;
  top: 0;
  z-index: 1;
}

#packet-table th {
  background: var(--surface);
  padding: 6px 10px;
  text-align: left;
  font-weight: 600;
  color: var(--text-dim);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  border-bottom: 1px solid var(--border);
}

#packet-table td {
  padding: 4px 10px;
  border-bottom: 1px solid var(--border);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 400px;
}

#packet-table tbody tr {
  cursor: pointer;
  transition: background 0.1s;
}

#packet-table tbody tr:hover {
  background: rgba(137, 180, 250, 0.06);
}

#packet-table tbody tr.selected {
  background: rgba(137, 180, 250, 0.12);
}

#packet-table tbody tr.send { background: var(--send-bg); }
#packet-table tbody tr.recv { background: var(--recv-bg); }

.col-index { width: 60px; }
.col-time  { width: 100px; }
.col-type  { width: 80px; }
.col-dir   { width: 70px; }
.col-len   { width: 70px; }
.col-summary { /* flex */ }

.type-Command { color: var(--cmd-color); }
.type-Event   { color: var(--evt-color); }
.type-ACL     { color: var(--acl-color); }
.type-SCO     { color: var(--sco-color); }

/* Detail Panel */
#detail-panel {
  border-top: 2px solid var(--border);
  background: var(--surface);
  padding: 16px 20px;
  max-height: 40vh;
  overflow-y: auto;
}

#detail-content {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 24px;
}

.detail-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.detail-field .label {
  font-size: 11px;
  color: var(--text-dim);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.detail-field .value {
  font-size: 13px;
  color: var(--text);
}

.detail-field.full-width {
  grid-column: 1 / -1;
}

.detail-field .hex-data {
  font-size: 12px;
  color: var(--accent);
  word-break: break-all;
  white-space: pre-wrap;
  background: var(--bg);
  padding: 8px;
  border-radius: 4px;
  margin-top: 4px;
}

.detail-field .params {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 2px 12px;
  font-size: 12px;
}

.detail-field .params .param-key {
  color: var(--text-dim);
}

.detail-field .params .param-val {
  color: var(--text);
}

/* Layout when file loaded */
body.loaded #drop-zone { display: none; }
body.loaded #table-container { display: block; height: calc(100vh - 90px); }
body.detail-open #table-container { height: calc(60vh - 90px); }
body.detail-open #detail-panel { display: block; }
```

- [ ] **Step 3: 创建目录结构和空 JS 文件**

```bash
mkdir -p D:/tmp/bt/css D:/tmp/bt/js
```

创建空的占位文件（后续 task 填充内容）：
- `js/btsnoop-parser.js`
- `js/hcidump-parser.js`
- `js/hci-decoder.js`
- `js/renderer.js`
- `js/exporter.js`
- `js/app.js`

每个文件初始内容为：
```javascript
// 将在后续 task 中实现
export {};
```

- [ ] **Step 4: 用 HTTP 服务器验证页面加载**

```bash
cd D:/tmp/bt && python -m http.server 8080
```

在浏览器打开 `http://localhost:8080`，确认页面显示拖拽区域和工具栏。

---

### Task 2: BTSnoop 解析器

**Files:**
- Create: `js/btsnoop-parser.js`

BTSnoop 二进制格式关键参数（从实际文件验证）：
- 文件头：16 字节（Magic 8 + Version 4 + Datalink Type 4）
- 记录头：24 字节（Original Length 4 + Included Length 4 + Flags 4 + Drops 4 + Timestamp 8）
- Datalink 1002：数据包含 H4 帧头字节（01=Command, 02=ACL, 03=SCO, 04=Event）
- Timestamp：8 字节大端微秒，从 2000-01-01 00:00:00 UTC 起
- Flags bit 0：方向（0=Send, 1=Receive）

- [ ] **Step 1: 实现 btsnoop-parser.js**

```javascript
// js/btsnoop-parser.js

const BTSNOOP_MAGIC = 0x6274736e6f6f7000n; // "btsnoop\0"
const BTSNOOP_HEADER_SIZE = 16;
const RECORD_HEADER_SIZE = 24;
const BTSNOOP_EPOCH_US = 946684800000000n; // 2000-01-01 00:00:00 UTC in microseconds from Unix epoch

const H4_TYPE_MAP = {
  1: 'Command',
  2: 'ACL',
  3: 'SCO',
  4: 'Event'
};

export function parseBtsnoop(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // Parse file header (16 bytes)
  const magic = view.getBigUint64(0, false); // big-endian
  if (magic !== BTSNOOP_MAGIC) {
    throw new Error('Not a valid BTSnoop file: invalid magic');
  }

  const version = view.getUint32(8, false);
  const datalinkType = view.getUint32(12, false);

  const isH4Framed = (datalinkType === 1002 || datalinkType === 1003);

  const packets = [];
  let offset = BTSNOOP_HEADER_SIZE;
  let index = 0;
  let firstTimestamp = null;

  while (offset + RECORD_HEADER_SIZE <= buffer.byteLength) {
    // Parse record header
    const originalLength = view.getUint32(offset, false);
    const includedLength = view.getUint32(offset + 4, false);
    const flags = view.getUint32(offset + 8, false);
    const drops = view.getUint32(offset + 12, false);
    const timestampHigh = view.getUint32(offset + 16, false);
    const timestampLow = view.getUint32(offset + 20, false);

    offset += RECORD_HEADER_SIZE;

    if (offset + includedLength > buffer.byteLength) break;

    // Extract packet data
    const packetBytes = bytes.slice(offset, offset + includedLength);
    offset += includedLength;

    // Decode timestamp (microseconds from 2000-01-01, big-endian 64-bit)
    const timestampUs = (BigInt(timestampHigh) << 32n) | BigInt(timestampLow);
    const unixUs = timestampUs + BTSNOOP_EPOCH_US;
    const timestampMs = Number(unixUs / 1000n);

    if (firstTimestamp === null) firstTimestamp = timestampMs;
    const relativeTime = ((timestampMs - firstTimestamp) / 1000).toFixed(3);

    // Decode direction and type
    const isReceived = (flags & 0x01) === 1;
    const direction = isReceived ? 'Receive' : 'Send';

    let type;
    let hciData;

    if (isH4Framed && includedLength > 0) {
      // Datalink 1002/1003: first byte is H4 type indicator
      const h4Type = packetBytes[0];
      type = H4_TYPE_MAP[h4Type] || 'Unknown';
      hciData = packetBytes.slice(1);
    } else {
      // Datalink 1001: type from flags bits 1-2
      const typeBits = (flags >> 1) & 0x03;
      const typeMap = ['Command', 'Event', 'ACL', 'SCO'];
      type = typeMap[typeBits] || 'Unknown';
      hciData = packetBytes;
    }

    index++;

    const rawHex = Array.from(hciData).map(b => b.toString(16).padStart(2, '0')).join(' ');

    packets.push({
      index,
      timestamp: timestampMs,
      relativeTime,
      type,
      direction,
      length: hciData.length,
      rawData: hciData,
      summary: '',
      decoded: {
        name: '',
        parameters: {},
        rawHex
      }
    });
  }

  return packets;
}

export function isBtsnoopFile(buffer) {
  if (buffer.byteLength < 16) return false;
  const view = new DataView(buffer);
  const magic = view.getBigUint64(0, false);
  return magic === BTSNOOP_MAGIC;
}
```

- [ ] **Step 2: 在浏览器控制台手动测试解析器**

启动 HTTP 服务器，在浏览器控制台中执行：
```javascript
const resp = await fetch('/btsnoop_hci_20260520_112622.log');
const buf = await resp.arrayBuffer();
const { parseBtsnoop, isBtsnoopFile } = await import('/js/btsnoop-parser.js');
console.log('Is BTSnoop:', isBtsnoopFile(buf));
const packets = parseBtsnoop(buf);
console.log('Packets:', packets.length, packets.slice(0, 3));
```

预期：显示 "Is BTSnoop: true"，以及前 3 个 packet 对象，包含正确的时间戳、类型和方向。

---

### Task 3: HCI 解码器

**Files:**
- Create: `js/hci-decoder.js`

包含 HCI Opcode 查找表（OGF/OCF → 命令名称）、Event Code 查找表、以及参数解析逻辑。

- [ ] **Step 1: 实现 hci-decoder.js**

```javascript
// js/hci-decoder.js

// OGF (Opcode Group Field) → 组名
const OGF_NAMES = {
  0x01: 'Link Control',
  0x02: 'Link Policy',
  0x03: 'Host Controller',
  0x04: 'Info Parameter',
  0x05: 'Status Parameter',
  0x06: 'Testing',
  0x08: 'LE Controller',
  0x3f: 'Vendor Specific'
};

// OGF + OCF → 命令名称
const HCI_COMMANDS = {
  // Link Control (OGF 0x01)
  '0401': 'Inquiry',
  '0402': 'Inquiry_Cancel',
  '0408': 'Create_Connection',
  '0409': 'Disconnect',
  '040A': 'Create_Connection_Cancel',
  '040B': 'Accept_Connection_Request',
  '040C': 'Reject_Connection_Request',
  '040D': 'Link_Key_Request_Reply',
  '040E': 'Link_Key_Request_Negative_Reply',
  '0410': 'PIN_Code_Request_Reply',
  '0411': 'PIN_Code_Request_Negative_Reply',
  '0416': 'Authentication_Requested',
  '0417': 'Set_Connection_Encryption',
  '041B': 'Remote_Name_Request',
  '041D': 'Remote_Name_Request_Cancel',
  '041F': 'Read_Remote_Supported_Features',
  '0420': 'Read_Remote_Extended_Features',
  '0423': 'IO_Capability_Request_Reply',
  '0424': 'User_Confirmation_Request_Reply',
  '0425': 'User_Confirmation_Request_Negative_Reply',
  '0426': 'User_Passkey_Request_Reply',
  '0428': 'Remote_OOB_Data_Request_Reply',
  '042C': 'IO_Capability_Request_Negative_Reply',
  '042D': 'Create_Physical_Link',
  '042E': 'Accept_Physical_Link',
  '0435': 'Create_Enhanced_Setup',
  '0436': 'Create_Enhanced_Accept',
  '0438': 'Read_Default_Erroneous_Data_Reporting',
  '0439': 'Write_Default_Erroneous_Data_Reporting',

  // Link Policy (OGF 0x02)
  '0801': 'Hold_Mode',
  '0803': 'Exit_Park_Mode',
  '0805': 'QoS_Setup',
  '080D': 'Sniff_Subrating',
  '080B': 'Read_Default_Link_Policy',
  '080C': 'Write_Default_Link_Policy',

  // Host Controller (OGF 0x03)
  '0C01': 'Set_Event_Mask',
  '0C03': 'Reset',
  '0C05': 'Set_Event_Filter',
  '0C08': 'Read_PIN_Type',
  '0C09': 'Write_PIN_Type',
  '0C0A': 'Delete_Stored_Link_Key',
  '0C0D': 'Write_Local_Name',
  '0C0E': 'Read_Local_Name',
  '0C0F': 'Read_Connection_Accept_Timeout',
  '0C10': 'Write_Connection_Accept_Timeout',
  '0C13': 'Read_Page_Timeout',
  '0C14': 'Write_Page_Timeout',
  '0C15': 'Read_Scan_Enable',
  '0C16': 'Write_Scan_Enable',
  '0C17': 'Read_Page_Scan_Activity',
  '0C18': 'Write_Page_Scan_Activity',
  '0C19': 'Read_Inquiry_Scan_Activity',
  '0C1A': 'Write_Inquiry_Scan_Activity',
  '0C1B': 'Read_Authentication_Enable',
  '0C1C': 'Write_Authentication_Enable',
  '0C1F': 'Read_Transmit_Power_Level',
  '0C24': 'Write_Inquiry_Mode',
  '0C25': 'Read_Inquiry_Mode',
  '0C2B': 'Write_Simple_Pairing_Mode',
  '0C2C': 'Read_Simple_Pairing_Mode',
  '0C33': 'Write_Inquiry_Scan_Type',
  '0C34': 'Read_Inquiry_Scan_Type',
  '0C36': 'Write_Page_Scan_Type',
  '0C45': 'Read_LE_Host_Support',
  '0C46': 'Write_LE_Host_Support',
  '0C48': 'Read_Secure_Connections_Host_Support',
  '0C49': 'Write_Secure_Connections_Host_Support',

  // Info Parameter (OGF 0x04)
  '1001': 'Read_Local_Version_Information',
  '1002': 'Read_Local_Supported_Commands',
  '1003': 'Read_Local_Supported_Features',
  '1004': 'Read_Local_Extended_Features',
  '1005': 'Read_Buffer_Size',
  '1009': 'Read_BD_ADDR',
  '1007': 'Read_Local_Supported_Codecs',

  // Status Parameter (OGF 0x05)
  '1401': 'Read_Failed_Contact_Counter',
  '1405': 'Get_Link_Quality',
  '1406': 'Read_RSSI',
  '1407': 'Read_AFH_Channel_Map',
  '1408': 'Read_Clock',

  // LE Controller (OGF 0x08)
  '2001': 'LE_Set_Event_Mask',
  '2002': 'LE_Read_Buffer_Size',
  '2003': 'LE_Read_Local_Supported_Features',
  '2004': 'LE_Set_Random_Address',
  '2005': 'LE_Set_Advertising_Parameters',
  '2006': 'LE_Read_Advertising_Channel_TX_Power',
  '2007': 'LE_Set_Advertising_Data',
  '2008': 'LE_Set_Scan_Response_Data',
  '2009': 'LE_Set_Advertise_Enable',
  '200A': 'LE_Set_Scan_Parameters',
  '200B': 'LE_Set_Scan_Enable',
  '200C': 'LE_Create_Connection',
  '200D': 'LE_Create_Connection_Cancel',
  '200E': 'LE_Read_White_List_Size',
  '200F': 'LE_Clear_White_List',
  '2010': 'LE_Add_Device_To_White_List',
  '2011': 'LE_Remove_Device_From_White_List',
  '2012': 'LE_Connection_Update',
  '2013': 'LE_Set_Host_Channel_Classification',
  '2014': 'LE_Read_Channel_Map',
  '2015': 'LE_Read_Remote_Used_Features',
  '2016': 'LE_Encrypt',
  '2017': 'LE_Rand',
  '2018': 'LE_Start_Encryption',
  '2019': 'LE_Long_Term_Key_Request_Reply',
  '201A': 'LE_Long_Term_Key_Request_Negative_Reply',
  '201B': 'LE_Read_Supported_States',
  '201C': 'LE_Receiver_Test',
  '201D': 'LE_Transmitter_Test',
  '201E': 'LE_Test_End',
  '2020': 'LE_Set_Advertising_Set_Random_Address',
  '2021': 'LE_Set_Extended_Advertising_Parameters',
  '2022': 'LE_Set_Extended_Advertising_Data',
  '2023': 'LE_Set_Extended_Scan_Response_Data',
  '2025': 'LE_Set_Extended_Advertising_Enable',
  '2026': 'LE_Read_Maximum_Advertising_Data_Length',
  '2028': 'LE_Read_Number_of_Supported_Advertising_Sets',
  '2029': 'LE_Remove_Advertising_Set',
  '202A': 'LE_Clear_Advertising_Sets',
  '202B': 'LE_Set_Periodic_Advertising_Parameters',
  '202C': 'LE_Set_Periodic_Advertising_Data',
  '202D': 'LE_Set_Periodic_Advertising_Enable',
  '2030': 'LE_Set_Extended_Scan_Parameters',
  '2031': 'LE_Set_Extended_Scan_Enable',
  '2032': 'LE_Extended_Create_Connection',
  '2037': 'LE_Read_PHY',
  '2038': 'LE_Set_Default_PHY',
  '2039': 'LE_Set_PHY',
  '203A': 'LE_Read_Transmit_Power',
  '2042': 'LE_Set_Privacy_Mode',
  '204D': 'LE_Add_Device_To_Resolving_List',
  '204E': 'LE_Remove_Device_From_Resolving_List',
  '204F': 'LE_Clear_Resolving_List',
  '2050': 'LE_Read_Resolving_List_Size',
  '2051': 'LE_Read_Peer_Resolvable_Address',
  '2052': 'LE_Read_Local_Resolvable_Address',
  '2053': 'LE_Set_Address_Resolution_Enable',
  '2054': 'LE_Set_Resolvable_Private_Address_Timeout',
  '2056': 'LE_Read_Suggested_Default_Data_Length',
  '2057': 'LE_Write_Suggested_Default_Data_Length',
  '2058': 'LE_Read_Local_P-256_Public_Key',
  '2059': 'LE_Generate_DHKey',
  '2068': 'LE_Write_LE_Host_Support',
  '206A': 'LE_Set_Data_Length',
  '206B': 'LE_Read_Suggested_Default_Data_Length',
  '206C': 'LE_Write_Suggested_Default_Data_Length',
  '206D': 'LE_Read_Local_P-256_Public_Key_Complete',
  '206E': 'LE_Generate_DHKey_Complete',
};

// Event Code → 事件名称
const HCI_EVENTS = {
  0x00: 'Unknown_Event',
  0x01: 'Inquiry_Complete',
  0x02: 'Inquiry_Result',
  0x03: 'Connection_Complete',
  0x04: 'Connection_Request',
  0x05: 'Disconnection_Complete',
  0x06: 'Authentication_Complete',
  0x07: 'Remote_Name_Request_Complete',
  0x08: 'Encryption_Change',
  0x09: 'Change_Connection_Link_Key_Complete',
  0x0A: 'Master_Link_Key_Complete',
  0x0B: 'Read_Remote_Supported_Features_Complete',
  0x0C: 'Read_Remote_Version_Information_Complete',
  0x0D: 'QoS_Setup_Complete',
  0x0E: 'Command_Complete',
  0x0F: 'Command_Status',
  0x10: 'Hardware_Error',
  0x11: 'Flush_Occurred',
  0x12: 'Role_Change',
  0x13: 'Number_Of_Completed_Packets',
  0x14: 'Mode_Change',
  0x15: 'Return_Link_Keys',
  0x16: 'PIN_Code_Request',
  0x17: 'Link_Key_Request',
  0x18: 'Link_Key_Notification',
  0x19: 'Loopback_Command',
  0x1A: 'Data_Buffer_Overflow',
  0x1B: 'Max_Slots_Change',
  0x1C: 'Read_Clock_Offset_Complete',
  0x1D: 'Connection_Packet_Type_Changed',
  0x1E: 'QoS_Violation',
  0x20: 'Page_Scan_Repetition_Mode_Change',
  0x21: 'Flow_Specification_Complete',
  0x22: 'Inquiry_Result_With_RSSI',
  0x23: 'Read_Remote_Extended_Features_Complete',
  0x2C: 'IO_Capability_Request',
  0x2D: 'IO_Capability_Response',
  0x2E: 'User_Confirmation_Request',
  0x2F: 'User_Passkey_Request',
  0x30: 'Remote_OOB_Data_Request',
  0x31: 'Simple_Pairing_Complete',
  0x33: 'Link_Supervision_Timeout_Changed',
  0x34: 'Enhanced_Flush_Complete',
  0x38: 'User_Passkey_Notification',
  0x39: 'Keypress_Notification',
  0x3B: 'Remote_Host_Supported_Features_Notification',
  0x3C: 'LE_Meta',
  0x3E: 'Physical_Link_Complete',
  0x40: 'Channel_Selected',
  0x41: 'Disconnect_Physical_Link_Complete',
  0x48: 'Logical_Link_Complete',
  0x49: 'Disconnect_Logical_Link_Complete',
  0x4A: 'Flow_Spec_Modify_Complete',
  0x4C: 'Number_Of_Completed_Data_Blocks',
  0x4E: 'AMP_Start_Test',
  0x4F: 'AMP_Test_End',
  0x50: 'AMP_Receiver_Report',
  0x52: 'Short_Range_Mode_Change_Complete',
  0x53: 'AMP_Status_Change',
};

// LE Meta Event Sub-Event Code → 名称
const LE_META_SUBEVENTS = {
  0x01: 'LE_Connection_Complete',
  0x02: 'LE_ADVERTISING_Report',
  0x03: 'LE_Connection_Update_Complete',
  0x04: 'LE_Read_Remote_Features_Complete',
  0x05: 'LE_Long_Term_Key_Request',
  0x06: 'LE_Remote_Connection_Parameter_Request',
  0x07: 'LE_Data_Length_Change',
  0x08: 'LE_Read_Local_P-256_Public_Key_Complete',
  0x09: 'LE_Generate_DHKey_Complete',
  0x0A: 'LE_Enhanced_Connection_Complete',
  0x0B: 'LE_Direct_Advertising_Report',
  0x0C: 'LE_PHY_Update_Complete',
  0x0D: 'LE_Extended_Advertising_Report',
  0x12: 'LE_Periodic_Advertising_Report',
  0x13: 'LE_Periodic_Advertising_Sync_Established',
  0x14: 'LE_Periodic_Advertising_Sync_Lost',
  0x15: 'LE_Scan_Timeout',
  0x16: 'LE_Advertising_Set_Terminated',
  0x17: 'LE_Scan_Request_Received',
  0x18: 'LE_Channel_Selection_Algorithm',
  0x19: 'LE_Connectionless_Packet_Transmit_Status',
  0x1A: 'LE_Connection_IQ_Report',
  0x1E: 'LE_BIG_Info_Advertising_Report',
};

// Error codes
const HCI_ERROR_CODES = {
  0x00: 'Success',
  0x01: 'Unknown HCI Command',
  0x02: 'Unknown Connection Identifier',
  0x03: 'Hardware Failure',
  0x04: 'Page Timeout',
  0x05: 'Authentication Failure',
  0x06: 'PIN or Key Missing',
  0x07: 'Memory Capacity Exceeded',
  0x08: 'Connection Timeout',
  0x09: 'Connection Limit Exceeded',
  0x0A: 'Synchronous Connection Limit Exceeded',
  0x0C: 'Command Disallowed',
  0x0D: 'Connection Rejected Limited Resources',
  0x0E: 'Connection Rejected Security Reasons',
  0x0F: 'Connection Rejected Unacceptable BD_ADDR',
  0x10: 'Connection Accept Timeout Exceeded',
  0x11: 'Unsupported Feature or Parameter',
  0x12: 'Invalid HCI Command Parameters',
  0x13: 'Remote User Terminated Connection',
  0x14: 'Remote Device Terminated due to Low Resources',
  0x15: 'Remote Device Terminated due to Power Off',
  0x16: 'Connection Terminated by Local Host',
  0x1A: 'Unsupported Remote Feature',
  0x1B: 'SCO Offset Rejected',
  0x1C: 'SCO Interval Rejected',
  0x1D: 'SCO Air Mode Rejected',
  0x1E: 'Invalid LMP Parameters',
  0x1F: 'Unspecified Error',
  0x20: 'Unsupported LMP Parameter Value',
  0x21: 'Role Change Not Allowed',
  0x22: 'LMP Response Timeout',
  0x23: 'LMP Error Transaction Collision',
  0x24: 'LMP PDU Not Allowed',
  0x25: 'Encryption Mode Not Acceptable',
  0x26: 'Link Key Cannot be Changed',
  0x27: 'Requested QoS Not Supported',
  0x28: 'Instant Passed',
  0x29: 'Pairing with Unit Key Not Supported',
  0x2A: 'Different Transaction Collision',
  0x2C: 'QoS Unacceptable Parameter',
  0x2D: 'QoS Rejected',
  0x2E: 'Channel Classification Not Supported',
  0x2F: 'Insufficient Security',
  0x30: 'Parameter out of Mandatory Range',
  0x31: 'Role Switch Pending',
  0x34: 'Reserved Slot Violation',
  0x35: 'Role Switch Failed',
  0x36: 'Extended Inquiry Response Too Large',
  0x37: 'Secure Simple Pairing Not Supported by Host',
  0x38: 'Host Busy Pairing',
  0x39: 'Connection Rejected No Suitable Channel',
  0x3A: 'Controller Busy',
  0x3B: 'Unacceptable Connection Parameters',
  0x3C: 'Advertising Timeout',
  0x3D: 'Connection Failed to be Established',
  0x3E: 'MAC Connection Failed',
  0x3F: 'Coarse Clock Adjustment Rejected',
};

function decodeCommand(data) {
  if (data.length < 3) return { name: 'Command (truncated)', parameters: {} };

  const opcode = data[0] | (data[1] << 8);
  const paramLen = data[2];
  const ogf = (opcode >> 10) & 0x3f;
  const ocf = opcode & 0x3ff;
  const key = ((ogf << 8) | ocf).toString(16).padStart(4, '0');
  const name = HCI_COMMANDS[key] || `Unknown_Command (OGF=${ogf}, OCF=0x${ocf.toString(16).padStart(4, '0')})`;
  const ogfName = OGF_NAMES[ogf] || `OGF ${ogf}`;

  const parameters = {
    'Opcode': `0x${opcode.toString(16).padStart(4, '0')}`,
    'OGF': `${ogf} (${ogfName})`,
    'OCF': `0x${ocf.toString(16).padStart(4, '0')}`,
    'Param Length': paramLen
  };

  // Specific command parameter parsing
  const params = data.slice(3);
  if (key === '0401') { // Inquiry
    if (params.length >= 3) {
      parameters['LAP'] = `0x${params[0].toString(16).padStart(2,'0')}${params[1].toString(16).padStart(2,'0')}${params[2].toString(16).padStart(2,'0')}`;
      if (params.length >= 4) parameters['Inquiry Length'] = `${params[3] * 1.28}s`;
      if (params.length >= 5) parameters['Num Responses'] = params[4] === 0 ? 'Unlimited' : params[4];
    }
  } else if (key === '0408') { // Create_Connection
    if (params.length >= 6) {
      const addr = Array.from(params.slice(0, 6)).reverse().map(b => b.toString(16).padStart(2, '0')).join(':');
      parameters['BD_ADDR'] = addr;
    }
  } else if (key === '0409') { // Disconnect
    if (params.length >= 3) {
      parameters['Connection Handle'] = `0x${(params[0] | (params[1] << 8) & 0x0FFF).toString(16).padStart(4, '0')}`;
      parameters['Reason'] = `${params[2]} (${HCI_ERROR_CODES[params[2]] || 'Unknown')`;
    }
  } else if (key === '0C03') { // Reset
    // No parameters
  } else if (key === '0C05') { // Set_Event_Filter
    if (params.length >= 1) {
      const filterTypes = { 0: 'Clear All', 1: 'Inquiry', 2: 'Connection Setup' };
      parameters['Filter Type'] = filterTypes[params[0]] || `Unknown (${params[0]})`;
    }
  } else if (key === '1001') { // Read_Local_Version_Information
    // No parameters
  } else if (key === '1004') { // Read_Local_Supported_Features
    // No parameters
  } else if (key === '1005') { // Read_Buffer_Size
    // No parameters
  } else if (key === '1009') { // Read_BD_ADDR
    // No parameters
  } else if (key === '2001') { // LE_Set_Event_Mask
    if (params.length >= 8) {
      const mask = Array.from(params.slice(0, 8)).map(b => b.toString(16).padStart(2, '0')).join('');
      parameters['Event Mask'] = `0x${mask}`;
    }
  } else if (key === '2005') { // LE_Set_Advertising_Parameters
    if (params.length >= 15) {
      parameters['Min Interval'] = params[0] | (params[1] << 8);
      parameters['Max Interval'] = params[2] | (params[3] << 8);
      parameters['Adv Type'] = ['ADV_IND', 'ADV_DIRECT_IND', 'ADV_SCAN_IND', 'ADV_NONCONN_IND', 'ADV_DIRECT_IND_LOW'][params[4]] || params[4];
    }
  } else if (key === '2007') { // LE_Set_Advertising_Data
    if (params.length >= 1) {
      parameters['Data Length'] = params[0];
      if (params.length > 1) {
        const advData = Array.from(params.slice(1, 1 + params[0])).map(b => b.toString(16).padStart(2, '0')).join(' ');
        parameters['Advertising Data'] = advData;
      }
    }
  } else if (key === '2009') { // LE_Set_Advertise_Enable
    if (params.length >= 1) parameters['Enable'] = params[0] ? 'true' : 'false';
  } else if (key === '200A') { // LE_Set_Scan_Parameters
    if (params.length >= 7) {
      parameters['Scan Type'] = params[0] ? 'Active' : 'Passive';
      parameters['Scan Interval'] = params[1] | (params[2] << 8);
      parameters['Scan Window'] = params[3] | (params[4] << 8);
    }
  } else if (key === '200B') { // LE_Set_Scan_Enable
    if (params.length >= 1) parameters['Scan Enable'] = params[0] ? 'true' : 'false';
    if (params.length >= 2) parameters['Filter Duplicates'] = params[1] ? 'true' : 'false';
  } else if (key === '200C') { // LE_Create_Connection
    if (params.length >= 25) {
      parameters['Scan Interval'] = params[0] | (params[1] << 8);
      parameters['Scan Window'] = params[2] | (params[3] << 8);
      const addr = Array.from(params.slice(7, 13)).reverse().map(b => b.toString(16).padStart(2, '0')).join(':');
      parameters['Peer Address'] = addr;
    }
  } else if (key === '2031') { // LE_Set_Extended_Scan_Enable
    if (params.length >= 6) {
      parameters['Enable'] = params[0] ? 'true' : 'false';
      parameters['Filter Duplicates'] = params[2];
    }
  } else if (key === '2042') { // LE_Set_Privacy_Mode
    if (params.length >= 7) {
      const addr = Array.from(params.slice(0, 6)).reverse().map(b => b.toString(16).padStart(2, '0')).join(':');
      parameters['Peer Address'] = addr;
      parameters['Privacy Mode'] = params[6] === 0 ? 'Network' : 'Device';
    }
  } else {
    // Generic: show raw parameter bytes
    if (params.length > 0) {
      parameters['Raw Params'] = Array.from(params).map(b => b.toString(16).padStart(2, '0')).join(' ');
    }
  }

  return { name, opcode, ogf, ocf, parameters };
}

function decodeEvent(data) {
  if (data.length < 2) return { name: 'Event (truncated)', parameters: {} };

  const eventCode = data[0];
  const paramLen = data[1];
  const name = HCI_EVENTS[eventCode] || `Unknown_Event (0x${eventCode.toString(16).padStart(2, '0')})`;
  const params = data.slice(2);

  const parameters = {
    'Event Code': `0x${eventCode.toString(16).padStart(2, '0')}`,
    'Param Length': paramLen
  };

  if (eventCode === 0x0E) { // Command Complete
    if (params.length >= 4) {
      const numCmdPkts = params[0];
      const opcode = params[1] | (params[2] << 8);
      const status = params[3];
      const ogf = (opcode >> 10) & 0x3f;
      const ocf = opcode & 0x3ff;
      const key = ((ogf << 8) | ocf).toString(16).padStart(4, '0');
      const cmdName = HCI_COMMANDS[key] || `Unknown (0x${opcode.toString(16).padStart(4, '0')})`;

      parameters['Num Commands'] = numCmdPkts;
      parameters['Command'] = `${cmdName} (0x${opcode.toString(16).padStart(4, '0')})`;
      parameters['Status'] = `${status} (${HCI_ERROR_CODES[status] || 'Unknown'})`;

      // Return parameters after status byte
      if (params.length > 4) {
        parameters['Return Params'] = Array.from(params.slice(4)).map(b => b.toString(16).padStart(2, '0')).join(' ');
      }
    }
  } else if (eventCode === 0x0F) { // Command Status
    if (params.length >= 4) {
      const status = params[0];
      const numCmdPkts = params[1];
      const opcode = params[2] | (params[3] << 8);
      const ogf = (opcode >> 10) & 0x3f;
      const ocf = opcode & 0x3ff;
      const key = ((ogf << 8) | ocf).toString(16).padStart(4, '0');
      const cmdName = HCI_COMMANDS[key] || `Unknown (0x${opcode.toString(16).padStart(4, '0')})`;

      parameters['Status'] = `${status} (${HCI_ERROR_CODES[status] || 'Unknown'})`;
      parameters['Num Commands'] = numCmdPkts;
      parameters['Command'] = `${cmdName} (0x${opcode.toString(16).padStart(4, '0')})`;
    }
  } else if (eventCode === 0x03) { // Connection Complete
    if (params.length >= 11) {
      parameters['Status'] = `${params[0]} (${HCI_ERROR_CODES[params[0]] || 'Unknown'})`;
      const handle = params[1] | ((params[2] & 0x0F) << 8);
      parameters['Connection Handle'] = `0x${handle.toString(16).padStart(4, '0')}`;
      const addr = Array.from(params.slice(3, 9)).reverse().map(b => b.toString(16).padStart(2, '0')).join(':');
      parameters['BD_ADDR'] = addr;
      parameters['Link Type'] = params[9];
      parameters['Encryption'] = params[10] ? 'Enabled' : 'Disabled';
    }
  } else if (eventCode === 0x05) { // Disconnection Complete
    if (params.length >= 4) {
      parameters['Status'] = `${params[0]} (${HCI_ERROR_CODES[params[0]] || 'Unknown'})`;
      const handle = params[1] | ((params[2] & 0x0F) << 8);
      parameters['Connection Handle'] = `0x${handle.toString(16).padStart(4, '0')}`;
      parameters['Reason'] = `${params[3]} (${HCI_ERROR_CODES[params[3]] || 'Unknown'})`;
    }
  } else if (eventCode === 0x3C) { // LE Meta
    if (params.length >= 1) {
      const subEvent = params[0];
      const subName = LE_META_SUBEVENTS[subEvent] || `Unknown LE Sub-Event (0x${subEvent.toString(16).padStart(2, '0')})`;
      parameters['Sub-Event'] = subName;

      const subParams = params.slice(1);
      if (subEvent === 0x01 && subParams.length >= 18) { // LE Connection Complete
        parameters['Status'] = `${subParams[0]} (${HCI_ERROR_CODES[subParams[0]] || 'Unknown'})`;
        const handle = subParams[1] | (subParams[2] << 8);
        parameters['Connection Handle'] = `0x${handle.toString(16).padStart(4, '0')}`;
        parameters['Role'] = subParams[3] ? 'Slave' : 'Master';
        const addr = Array.from(subParams.slice(4, 10)).reverse().map(b => b.toString(16).padStart(2, '0')).join(':');
        parameters['Peer Address'] = addr;
        parameters['Conn Interval'] = subParams[10] | (subParams[11] << 8);
        parameters['Conn Latency'] = subParams[12] | (subParams[13] << 8);
        parameters['Supervision Timeout'] = subParams[14] | (subParams[15] << 8);
      } else if (subEvent === 0x02 && subParams.length >= 2) { // LE Advertising Report
        parameters['Num Reports'] = subParams[0];
        if (subParams.length > 1) {
          const advTypes = ['ADV_IND', 'ADV_DIRECT_IND', 'ADV_SCAN_IND', 'ADV_NONCONN_IND', 'SCAN_RSP'];
          parameters['Event Type'] = advTypes[subParams[1]] || `Unknown (${subParams[1]})`;
        }
      } else if (subEvent === 0x07 && subParams.length >= 5) { // LE Data Length Change
        const handle = subParams[0] | (subParams[1] << 8);
        parameters['Connection Handle'] = `0x${handle.toString(16).padStart(4, '0')}`;
      } else if (subEvent === 0x0D && subParams.length >= 2) { // LE Extended Advertising Report
        parameters['Num Reports'] = subParams[0];
      } else if (subParams.length > 0) {
        parameters['Raw Params'] = Array.from(subParams).map(b => b.toString(16).padStart(2, '0')).join(' ');
      }
    }
  } else if (eventCode === 0x10) { // Hardware Error
    if (params.length >= 1) {
      parameters['Error Code'] = `0x${params[0].toString(16).padStart(2, '0')}`;
    }
  } else if (eventCode === 0x13) { // Number Of Completed Packets
    if (params.length >= 1) {
      const numHandles = params[0];
      parameters['Num Handles'] = numHandles;
      let off = 1;
      for (let i = 0; i < numHandles && off + 3 < params.length; i++) {
        const handle = params[off] | ((params[off + 1] & 0x0F) << 8);
        const completed = params[off + 2] | (params[off + 3] << 8);
        parameters[`Handle 0x${handle.toString(16).padStart(4, '0')}`] = `${completed} completed`;
        off += 4;
      }
    }
  } else {
    if (params.length > 0) {
      parameters['Raw Params'] = Array.from(params).map(b => b.toString(16).padStart(2, '0')).join(' ');
    }
  }

  return { name, eventCode, parameters };
}

function decodeACL(data) {
  if (data.length < 4) return { name: 'ACL (truncated)', parameters: {} };

  const handle = data[0] | ((data[1] & 0x0F) << 8);
  const pbFlag = (data[1] >> 4) & 0x03;
  const length = data[2] | (data[3] << 8);

  const pbNames = ['First Non-flushable', 'Continuing', 'First Flushable', 'Complete'];
  const parameters = {
    'Connection Handle': `0x${handle.toString(16).padStart(4, '0')}`,
    'PB Flag': `${pbFlag} (${pbNames[pbFlag] || 'Unknown'})`,
    'Data Length': length
  };

  const payload = data.slice(4);
  if (payload.length >= 4) {
    // Try to identify L2CAP
    const l2capLen = payload[0] | (payload[1] << 8);
    const l2capCid = payload[2] | (payload[3] << 8);
    const cidNames = { 0x0001: 'Signaling', 0x0004: 'Attribute', 0x0005: 'Signaling (LE)', 0x0006: 'SMP', 0x0007: 'SMP (BR/EDR)' };
    parameters['L2CAP CID'] = `${l2capCid} (${cidNames[l2capCid] || 'Data'})`;
    parameters['L2CAP Length'] = l2capLen;
  }

  if (payload.length > 0) {
    parameters['Payload'] = Array.from(payload).map(b => b.toString(16).padStart(2, '0')).join(' ');
  }

  return { name: 'ACL Data', parameters };
}

function decodeSCO(data) {
  if (data.length < 3) return { name: 'SCO (truncated)', parameters: {} };

  const handle = data[0] | ((data[1] & 0x0F) << 8);
  const length = data[2];

  const parameters = {
    'Connection Handle': `0x${handle.toString(16).padStart(4, '0')}`,
    'Data Length': length
  };

  if (data.length > 3) {
    parameters['Data'] = Array.from(data.slice(3)).map(b => b.toString(16).padStart(2, '0')).join(' ');
  }

  return { name: 'SCO Data', parameters };
}

export function decodePacket(packet) {
  let decoded;
  const data = packet.rawData;

  switch (packet.type) {
    case 'Command':
      decoded = decodeCommand(data);
      break;
    case 'Event':
      decoded = decodeEvent(data);
      break;
    case 'ACL':
      decoded = decodeACL(data);
      break;
    case 'SCO':
      decoded = decodeSCO(data);
      break;
    default:
      decoded = { name: `Unknown (${packet.type})`, parameters: {} };
  }

  packet.summary = decoded.name;
  packet.decoded = {
    ...decoded,
    rawHex: packet.decoded.rawHex
  };

  return packet;
}
```

- [ ] **Step 2: 在浏览器控制台验证解码器**

```javascript
const { decodePacket } = await import('/js/hci-decoder.js');
// 配合 Task 2 的解析结果测试
const testPacket = { type: 'Event', rawData: new Uint8Array([0x0e, 0x04, 0x01, 0x32, 0xfc, 0x00]), decoded: { rawHex: '0e 04 01 32 fc 00' } };
decodePacket(testPacket);
console.log(testPacket.summary); // 预期: "Command_Complete"
```

---

### Task 4: 渲染器 — 表格和详情面板

**Files:**
- Create: `js/renderer.js`

- [ ] **Step 1: 实现 renderer.js**

```javascript
// js/renderer.js

let allPackets = [];
let filteredPackets = [];
let selectedIndex = -1;

const tableBody = document.getElementById('packet-tbody');
const detailPanel = document.getElementById('detail-panel');
const detailContent = document.getElementById('detail-content');
const filterType = document.getElementById('filter-type');
const filterDirection = document.getElementById('filter-direction');
const filterSearch = document.getElementById('filter-search');
const packetCount = document.getElementById('packet-count');

export function setPackets(packets) {
  allPackets = packets;
  filteredPackets = [...packets];
  selectedIndex = -1;
  renderTable();
  updateCount();
}

function renderTable() {
  // Use DocumentFragment for performance
  const fragment = document.createDocumentFragment();

  filteredPackets.forEach(pkt => {
    const tr = document.createElement('tr');
    tr.className = pkt.direction === 'Send' ? 'send' : 'recv';
    tr.dataset.index = pkt.index;

    tr.innerHTML = `
      <td class="col-index">${pkt.index}</td>
      <td class="col-time">${pkt.relativeTime}</td>
      <td class="col-type"><span class="type-${pkt.type}">${pkt.type}</span></td>
      <td class="col-dir">${pkt.direction === 'Send' ? '→' : '←'}</td>
      <td class="col-len">${pkt.length}</td>
      <td class="col-summary" title="${escapeHtml(pkt.summary)}">${escapeHtml(pkt.summary)}</td>
    `;

    tr.addEventListener('click', () => selectPacket(pkt, tr));
    fragment.appendChild(tr);
  });

  tableBody.innerHTML = '';
  tableBody.appendChild(fragment);
}

function selectPacket(pkt, tr) {
  // Deselect previous
  const prev = tableBody.querySelector('.selected');
  if (prev) prev.classList.remove('selected');

  tr.classList.add('selected');
  selectedIndex = pkt.index;
  renderDetail(pkt);
}

function renderDetail(pkt) {
  const d = pkt.decoded;
  let html = '';

  // Header fields
  html += detailField('Index', pkt.index);
  html += detailField('Time', pkt.relativeTime + 's');
  html += detailField('Type', `<span class="type-${pkt.type}">${pkt.type}</span>`);
  html += detailField('Direction', pkt.direction);
  html += detailField('Length', `${pkt.length} bytes`);

  // Decoded fields
  if (d.opcode !== undefined) {
    html += detailField('Opcode', d.opcode);
    if (d.ogf !== undefined) html += detailField('OGF', d.ogf);
    if (d.ocf !== undefined) html += detailField('OCF', `0x${d.ocf.toString(16).padStart(4, '0')}`);
  }
  if (d.eventCode !== undefined) {
    html += detailField('Event Code', `0x${d.eventCode.toString(16).padStart(2, '0')}`);
  }

  // Parameters
  if (d.parameters && Object.keys(d.parameters).length > 0) {
    html += `<div class="detail-field full-width"><span class="label">Parameters</span><div class="params">`;
    for (const [key, val] of Object.entries(d.parameters)) {
      html += `<span class="param-key">${escapeHtml(key)}:</span><span class="param-val">${escapeHtml(String(val))}</span>`;
    }
    html += `</div></div>`;
  }

  // Raw Hex
  html += `<div class="detail-field full-width"><span class="label">Raw Data</span><div class="hex-data">${escapeHtml(d.rawHex)}</div></div>`;

  detailContent.innerHTML = html;
  detailPanel.classList.remove('hidden');
  document.body.classList.add('detail-open');
}

function detailField(label, value) {
  return `<div class="detail-field"><span class="label">${escapeHtml(label)}</span><span class="value">${value}</span></div>`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function updateCount() {
  packetCount.textContent = `${filteredPackets.length} / ${allPackets.length} packets`;
}

export function applyFilter() {
  const typeVal = filterType.value;
  const dirVal = filterDirection.value;
  const searchVal = filterSearch.value.toLowerCase().trim();

  filteredPackets = allPackets.filter(pkt => {
    if (typeVal && pkt.type !== typeVal) return false;
    if (dirVal && pkt.direction !== dirVal) return false;
    if (searchVal) {
      const haystack = `${pkt.summary} ${pkt.decoded.rawHex} ${pkt.type} ${pkt.index}`.toLowerCase();
      if (!haystack.includes(searchVal)) return false;
    }
    return true;
  });

  selectedIndex = -1;
  detailPanel.classList.add('hidden');
  document.body.classList.remove('detail-open');
  renderTable();
  updateCount();
}

export function getFilteredPackets() {
  return filteredPackets;
}
```

- [ ] **Step 2: 在浏览器中验证渲染器（配合 app.js 联调时验证）**

启动 HTTP 服务器，上传一个 BTSnoop 文件，确认表格显示正确。

---

### Task 5: hcidump 文本格式解析器

**Files:**
- Create: `js/hcidump-parser.js`

- [ ] **Step 1: 实现 hcidump-parser.js**

```javascript
// js/hcidump-parser.js

// hcidump 文本格式示例:
// < 2026-05-20 10:00:00.000000
//     04 0E 04 01 32 FC 00
// > 2026-05-20 10:00:00.001000
//     01 03 0C 00

// 也可以是简化格式:
// HCI Event: 0x0e len 4
//   01 32 fc 00

export function parseHcidump(text) {
  const lines = text.split('\n');
  const packets = [];
  let index = 0;
  let firstTimestamp = null;

  let currentRecord = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Try to match record start patterns

    // Pattern 1: "> HCI Command:" or "< HCI Event:" etc.
    const stdMatch = line.match(/^([><])\s+(.*)/);
    if (stdMatch) {
      // Save previous record
      if (currentRecord) {
        packets.push(finalizeRecord(currentRecord, firstTimestamp, () => { index++; return index; }));
        if (firstTimestamp === null && currentRecord.timestamp) {
          firstTimestamp = currentRecord.timestamp;
        }
      }

      const direction = stdMatch[1] === '>' ? 'Send' : 'Receive';
      const rest = stdMatch[2];

      let type = 'Unknown';
      let name = '';

      if (/HCI\s+Command/i.test(rest)) {
        type = 'Command';
        name = rest.replace(/HCI\s+Command:\s*/i, '');
      } else if (/HCI\s+Event/i.test(rest)) {
        type = 'Event';
        name = rest.replace(/HCI\s+Event:\s*/i, '');
      } else if (/ACL\s+data/i.test(rest)) {
        type = 'ACL';
        name = rest.replace(/ACL\s+data:\s*/i, '');
      } else if (/SCO\s+data/i.test(rest)) {
        type = 'SCO';
        name = rest.replace(/SCO\s+data:\s*/i, '');
      }

      currentRecord = {
        direction,
        type,
        name,
        hexLines: [],
        timestamp: null,
        timeStr: ''
      };

      // Try to extract timestamp from rest of line or next line
      const tsMatch = rest.match(/(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2}\.\d+)/);
      if (tsMatch) {
        currentRecord.timestamp = new Date(`${tsMatch[1]}T${tsMatch[2]}Z`).getTime();
        currentRecord.timeStr = tsMatch[0];
      }

      continue;
    }

    // Pattern 2: date timestamp line
    const dateMatch = line.match(/^(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d+)/);
    if (dateMatch && currentRecord && currentRecord.hexLines.length === 0) {
      currentRecord.timestamp = new Date(`${dateMatch[1]}Z`).getTime();
      currentRecord.timeStr = dateMatch[1];
      continue;
    }

    // Pattern 3: hex data line
    const hexMatch = line.match(/^([0-9a-fA-F]{2}(\s+[0-9a-fA-F]{2})*)/);
    if (hexMatch && currentRecord) {
      currentRecord.hexLines.push(hexMatch[1].trim());
      continue;
    }

    // Pattern 4: Simple "Event 0x0e plen 4" format
    const simpleMatch = line.match(/^(Command|Event|ACL|SCO)\s+(?:0x([0-9a-fA-F]+)|opcode\s+0x([0-9a-fA-F]+))\s+(?:plen\s+)?(\d+)/i);
    if (simpleMatch) {
      if (currentRecord) {
        packets.push(finalizeRecord(currentRecord, firstTimestamp, () => { index++; return index; }));
        if (firstTimestamp === null && currentRecord.timestamp) {
          firstTimestamp = currentRecord.timestamp;
        }
      }

      const typeMap = { 'Command': 'Command', 'Event': 'Event', 'ACL': 'ACL', 'SCO': 'SCO' };
      currentRecord = {
        direction: 'Unknown',
        type: typeMap[simpleMatch[1]] || 'Unknown',
        name: '',
        hexLines: [],
        timestamp: null,
        timeStr: ''
      };
      continue;
    }
  }

  // Finalize last record
  if (currentRecord) {
    packets.push(finalizeRecord(currentRecord, firstTimestamp, () => { index++; return index; }));
  }

  // Recalculate relative times
  if (packets.length > 0 && packets[0].timestamp > 0) {
    const base = packets[0].timestamp;
    packets.forEach(p => {
      p.relativeTime = ((p.timestamp - base) / 1000).toFixed(3);
    });
  }

  return packets;
}

function finalizeRecord(record, firstTimestamp, getIndex) {
  const hexStr = record.hexLines.join(' ');
  const bytes = hexStr.split(/\s+/).filter(h => h.length === 2).map(h => parseInt(h, 16));
  const rawData = new Uint8Array(bytes);
  const rawHex = Array.from(rawData).map(b => b.toString(16).padStart(2, '0')).join(' ');

  const idx = getIndex();

  return {
    index: idx,
    timestamp: record.timestamp || 0,
    relativeTime: firstTimestamp && record.timestamp
      ? ((record.timestamp - firstTimestamp) / 1000).toFixed(3)
      : idx === 1 ? '0.000' : '...',
    type: record.type,
    direction: record.direction === 'Unknown' ? 'Send' : record.direction,
    length: rawData.length,
    rawData,
    summary: record.name || '',
    decoded: {
      name: record.name || '',
      parameters: {},
      rawHex
    }
  };
}

export function isHcidumpText(text) {
  // Check if text looks like hcidump format
  const firstLines = text.split('\n').slice(0, 10).join('\n');
  // Contains hex data lines and direction markers
  return /^[><]/m.test(firstLines) || /HCI\s+(Command|Event)/im.test(firstLines);
}
```

- [ ] **Step 2: 在浏览器中验证 hcidump 解析器**

如果有 hcidump 格式文件，上传测试。否则在控制台手动测试：
```javascript
const testInput = `> HCI Command: Reset
    03 0c 00
< HCI Event: Command Complete
    0e 04 01 03 0c 00`;
const { parseHcidump } = await import('/js/hcidump-parser.js');
const packets = parseHcidump(testInput);
console.log(packets);
```

---

### Task 6: 导出功能

**Files:**
- Create: `js/exporter.js`

- [ ] **Step 1: 实现 exporter.js**

```javascript
// js/exporter.js

export function exportJSON(packets) {
  const data = packets.map(pkt => ({
    index: pkt.index,
    time: pkt.relativeTime,
    type: pkt.type,
    direction: pkt.direction,
    length: pkt.length,
    summary: pkt.summary,
    decoded: {
      name: pkt.decoded.name,
      parameters: pkt.decoded.parameters,
      rawHex: pkt.decoded.rawHex
    }
  }));

  const json = JSON.stringify(data, null, 2);
  download(json, 'hci-log.json', 'application/json');
}

export function exportCSV(packets) {
  const headers = ['Index', 'Time', 'Type', 'Direction', 'Length', 'Summary', 'Raw Hex'];
  const rows = packets.map(pkt => [
    pkt.index,
    pkt.relativeTime,
    pkt.type,
    pkt.direction,
    pkt.length,
    `"${pkt.summary.replace(/"/g, '""')}"`,
    `"${pkt.decoded.rawHex}"`
  ]);

  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  download(csv, 'hci-log.csv', 'text/csv');
}

function download(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
```

- [ ] **Step 2: 在浏览器中验证导出功能（配合 app.js 联调时验证）**

---

### Task 7: 入口 app.js — 串联所有模块

**Files:**
- Create: `js/app.js`

- [ ] **Step 1: 实现 app.js**

```javascript
// js/app.js

import { parseBtsnoop, isBtsnoopFile } from './btsnoop-parser.js';
import { parseHcidump, isHcidumpText } from './hcidump-parser.js';
import { decodePacket } from './hci-decoder.js';
import { setPackets, applyFilter, getFilteredPackets } from './renderer.js';
import { exportJSON, exportCSV } from './exporter.js';

// DOM elements
const fileInput = document.getElementById('file-input');
const uploadLabel = document.getElementById('upload-label');
const dropZone = document.getElementById('drop-zone');
const filterBar = document.getElementById('filter-bar');
const tableContainer = document.getElementById('table-container');
const exportControls = document.getElementById('export-controls');
const filterTypeEl = document.getElementById('filter-type');
const filterDirEl = document.getElementById('filter-direction');
const filterSearchEl = document.getElementById('filter-search');
const btnExportJson = document.getElementById('btn-export-json');
const btnExportCsv = document.getElementById('btn-export-csv');
const detailPanel = document.getElementById('detail-panel');

// File handling
fileInput.addEventListener('change', (e) => {
  if (e.target.files.length > 0) {
    loadFile(e.target.files[0]);
  }
});

// Drag and drop
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  if (e.dataTransfer.files.length > 0) {
    loadFile(e.dataTransfer.files[0]);
  }
});

// Also allow drop on the whole page when file is already loaded
document.body.addEventListener('dragover', (e) => {
  e.preventDefault();
});

document.body.addEventListener('drop', (e) => {
  e.preventDefault();
  if (e.dataTransfer.files.length > 0) {
    loadFile(e.dataTransfer.files[0]);
  }
});

// Filters
filterTypeEl.addEventListener('change', applyFilter);
filterDirEl.addEventListener('change', applyFilter);
filterSearchEl.addEventListener('input', debounce(applyFilter, 200));

// Export
btnExportJson.addEventListener('click', () => {
  exportJSON(getFilteredPackets());
});

btnExportCsv.addEventListener('click', () => {
  exportCSV(getFilteredPackets());
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    detailPanel.classList.add('hidden');
    document.body.classList.remove('detail-open');
  }
});

async function loadFile(file) {
  let packets;

  try {
    // Read as ArrayBuffer first to check for BTSnoop
    const buffer = await file.arrayBuffer();

    if (isBtsnoopFile(buffer)) {
      packets = parseBtsnoop(buffer);
    } else {
      // Try as text (hcidump)
      const text = await file.text();
      if (isHcidumpText(text)) {
        packets = parseHcidump(text);
      } else {
        alert('无法识别的日志格式。请提供 BTSnoop 或 hcidump 格式的文件。');
        return;
      }
    }

    // Decode all packets
    packets.forEach(pkt => decodePacket(pkt));

    // Update UI
    uploadLabel.textContent = file.name;
    document.body.classList.add('loaded');
    dropZone.classList.add('hidden');
    filterBar.classList.remove('hidden');
    tableContainer.classList.remove('hidden');
    exportControls.classList.remove('hidden');
    detailPanel.classList.add('hidden');
    document.body.classList.remove('detail-open');

    // Reset filters
    filterTypeEl.value = '';
    filterDirEl.value = '';
    filterSearchEl.value = '';

    // Render
    setPackets(packets);

  } catch (err) {
    console.error('解析文件失败:', err);
    alert(`解析文件失败: ${err.message}`);
  }
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}
```

- [ ] **Step 2: 端到端验证**

启动 HTTP 服务器，打开浏览器 `http://localhost:8080`：
1. 拖拽一个 BTSnoop 日志文件（如 `btsnoop_hci_20260520_112622.log`）到页面
2. 确认表格显示所有解析后的 packet
3. 点击某行确认详情面板展开
4. 使用过滤器测试过滤功能
5. 测试导出 JSON 和 CSV
6. 按 Escape 关闭详情面板

---

### Task 8: 最终集成测试和提交

**Files:**
- All files

- [ ] **Step 1: 用多个日志文件测试**

依次加载目录中的不同大小的日志文件，确认：
- 小文件（18KB `btsnoop_hci_20260520_162615.log`）：正常解析和显示
- 大文件（10MB `btsnoop_hci_20260521_191649.log`）：能正常加载（可能需要几秒）
- 过滤器在大文件上正常工作

- [ ] **Step 2: 提交代码**

```bash
cd D:/tmp/bt
git init
git add index.html css/ js/ docs/
git commit -m "feat: HCI Log Viewer - BTSnoop/hcidump parser with web UI

- Parse BTSnoop binary format (datalink 1002/H4)
- Parse hcidump text format
- HCI command/event/ACL/SCO decoding with opcode tables
- Table view with type/direction/search filtering
- Detail panel with field-level parsing
- Export to JSON and CSV
- Pure static HTML, no dependencies"
```
