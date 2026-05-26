# HCI Log Viewer 测试工程设计

## 目标

为 HCI Log Viewer 搭建单元测试工程，以解析器正确性为首要目标，确保协议解码逻辑不被破坏。

## 技术选型

- **框架**：Vitest（原生 ESM 支持、零配置、内置覆盖率）
- **环境**：Node.js，纯数据处理模块无需 jsdom
- **依赖**：仅 vitest 一个 devDependency

## 项目结构

```
hci_log_viewer/
├── package.json
├── vitest.config.js
├── test/
│   ├── btsnoop-parser.test.js
│   ├── hcidump-parser.test.js
│   ├── hci-decoder.test.js
│   └── exporter.test.js
```

## 测试覆盖范围

### 第一优先级：解析器正确性

**btsnoop-parser.js**
- `isBtsnoopFile()`：magic 校验（有效/无效/空 buffer）
- `parseBtsnoop()`：H4 帧类型映射（Command=1, ACL=2, SCO=3, Event=4）
- 时间戳解析：btsnoop epoch 到 Unix 时间转换
- 方向判断：flags bit0 决定 Send/Receive
- 多包顺序解析、index 递增
- relativeTime 计算（首包为基准）

**hcidump-parser.js**
- `isHcidumpText()`：格式识别（`>` / `<` 前缀、HCI Command/Event 关键字）
- `parseHcidump()`：方向解析（`>` = Send, `<` = Receive）
- 类型解析（Command/Event/ACL/SCO）
- hex 数据行收集与合并
- 时间戳提取与 relativeTime 计算

**hci-decoder.js**
- `decodePacket()` 路由：按 packet.type 分发到 Command/Event/ACL/SCO 解码器
- Command 解码：opcode 拆分 OGF/OCF、已知命令名称查找、参数解析（BD_ADDR、Handle 等）
- Event 解码：event code 识别、Command Complete/Status 参数解码
- LE Meta Event：子事件解码（Connection Complete、Advertising Report、Extended Advertising Report 等）
- ACL 解码：Handle/PB/BC 标志、L2CAP 头部、ATT/SMP 协议解码
- AD Structure 解析：Flags、Local Name、Service UUID、Manufacturer Data 等
- APCF 厂商命令解码
- 截断包处理（数据不足时优雅降级）

### 第二优先级：导出功能

**exporter.js**
- `exportJSON()`：输出结构正确的 JSON
- `exportCSV()`：CSV 格式正确、引号转义、中文摘要处理

### 暂不覆盖

- renderer.js / app.js（DOM 深度耦合，mock 成本高收益低）

## 测试数据策略

- **btsnoop-parser**：代码手工构造 ArrayBuffer（btsnoop header + 已知 HCI 包）
- **hci-decoder**：直接构造 Uint8Array 表示各种 HCI 包，精确验证字段
- **hcidump-parser**：内联多行字符串常量
- **exporter**：构造模拟 packet 对象

## 配置

- vitest.config.js：ESM 模式，test 目录约定
- package.json：仅 vitest devDependency，`"type": "module"`，`"test"` 脚本
