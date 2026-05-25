# HCI Log Viewer 网站设计

## 概述

一个纯静态多文件网站，用于读取和解析蓝牙 HCI（Host Controller Interface）日志文件，面向开发者调试蓝牙通信问题。

## 需求

- 支持 BTSnoop 二进制格式（`.log`）和 hcidump 文本格式
- 拖拽或点击上传日志文件
- 以表格形式展示解析后的 HCI 包列表
- 支持按类型（Command/Event/ACL/SCO）、方向（发送/接收）过滤和关键词搜索
- 点击表格行展开详情面板，显示字段级解析
- 导出当前视图为 JSON 或 CSV

## 技术栈

- 纯静态 HTML + CSS + JavaScript（ES Module）
- 无外部依赖，无需构建工具
- 通过 `python -m http.server` 或类似方式本地运行

## 项目结构

```
bt/
├── index.html              # 主页面
├── css/
│   └── style.css           # 所有样式
├── js/
│   ├── app.js              # 入口，初始化和事件绑定
│   ├── btsnoop-parser.js   # BTSnoop 二进制格式解析器
│   ├── hcidump-parser.js   # hcidump 文本格式解析器
│   ├── hci-decoder.js      # HCI 命令/事件/数据包解码
│   ├── renderer.js         # 渲染日志表格和详情面板
│   └── exporter.js         # 导出为 JSON/CSV
```

## 数据格式

### BTSnoop 二进制格式

**文件头（24 字节）：**
- Magic: `btsnoop\0`（8 字节）
- Version: 2（4 字节，大端序）
- Datalink Type: 1001 (HCI UART) 或 1002 (HCI BCSP) 等（4 字节，大端序）

**每条记录：**
- Original Length: 4 字节，大端序
- Included Length: 4 字节，大端序
- Packet Flags: 4 字节 — bit 0 = direction (0=send, 1=recv)，bits 1-2 = type
- Cumulative Drops: 4 字节
- Timestamp: 8 字节微秒（从 2000-01-01 00:00:00 UTC 起）
- Packet Data: Included Length 字节

**Packet Type 解码（from flags bits 1-2）：**
- 0: HCI Command (host → controller)
- 1: HCI Event (controller → host)
- 2: ACL Data
- 3: SCO Data

### hcidump 文本格式

按行解析，识别以下标记：
- `> HCI Command` — 发送的命令
- `< HCI Event` — 接收的事件
- `> ACL data` / `< ACL data` — ACL 数据
- `> SCO data` / `< SCO data` — SCO 数据

每条记录包含时间戳和十六进制数据行。

## UI 设计

### 布局

```
┌─────────────────────────────────────────────────┐
│  HCI Log Viewer    [选择文件/拖拽上传]  [导出▼]  │
├─────────────────────────────────────────────────┤
│ 过滤栏: [类型▼] [方向▼] [搜索 Opcode/数据...]   │
├────┬──────┬───────┬────────┬──────────┬─────────┤
│ #  │ 时间 │ 类型  │ 方向   │  长度    │ 摘要    │
├────┼──────┼───────┼────────┼──────────┼─────────┤
│ 详情面板（点击行展开）                             │
│ - Opcode / Event Code 解码                       │
│ - 参数字段解析                                    │
│ - Raw Hex 数据                                   │
└─────────────────────────────────────────────────┘
```

### 交互

1. **文件上传**：拖拽或点击按钮选择文件，根据文件头自动识别格式（BTSnoop vs hcidump）
2. **表格展示**：虚拟滚动优化大文件性能，显示序号、时间戳、类型、方向、长度、摘要
3. **过滤搜索**：实时过滤，类型下拉、方向下拉、关键词输入框
4. **详情面板**：点击表格行在下方展开详情，显示完整字段解析和原始 hex 数据
5. **导出**：导出当前过滤后的数据为 JSON 或 CSV

## 模块职责

### btsnoop-parser.js
- 接收 ArrayBuffer，返回解析后的记录数组
- 解析文件头验证格式
- 逐条读取记录，提取 flags、timestamp、raw data
- 输出统一的 packet 对象格式

### hcidump-parser.js
- 接收文本字符串，返回解析后的记录数组
- 逐行解析识别记录边界
- 提取方向、类型、时间戳和十六进制数据
- 输出与 btsnoop-parser 相同的统一格式

### hci-decoder.js
- 接收原始 packet 数据，返回解码后的字段信息
- 包含 HCI Opcode 表（OGF/OCF → 命令名称）
- 包含 HCI Event Code 表
- 解析命令参数、事件参数
- 生成人类可读的摘要文本

### renderer.js
- 渲染表格行
- 处理过滤和搜索
- 渲染详情面板
- 管理虚拟滚动（如需要）

### exporter.js
- 将 packet 数组导出为 JSON（格式化输出）
- 将 packet 数组导出为 CSV（序号、时间、类型、方向、长度、摘要、Raw Hex）

### app.js
- 初始化所有模块
- 绑定文件上传事件
- 协调各模块交互

## 统一 Packet 对象格式

```javascript
{
  index: Number,          // 序号（从 1 开始）
  timestamp: Number,      // 毫秒时间戳
  relativeTime: String,   // 相对时间字符串（如 "0.001"）
  type: String,           // "Command" | "Event" | "ACL" | "SCO"
  direction: String,      // "Send" | "Receive"
  length: Number,         // 原始数据长度
  rawData: Uint8Array,    // 原始字节数据
  summary: String,        // 解码后的摘要（由 hci-decoder 填充）
  decoded: {              // 解码详情（由 hci-decoder 填充）
    name: String,         // 命令/事件名称
    opcode: Number,       // Opcode（Command）
    eventCode: Number,    // Event Code（Event）
    ogf: Number,          // OGF（Command）
    ocf: Number,          // OCF（Command）
    parameters: Object,   // 解析后的参数键值对
    rawHex: String        // 原始十六进制字符串
  }
}
```
