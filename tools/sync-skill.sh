#!/usr/bin/env bash
# tools/sync-skill.sh — 同步分析脚本和参考文档到 skill 目录
# 用法: bash tools/sync-skill.sh
# 效果: 将 js/ 下的分析模块 + tools/references/ 同步到 .claude/skills/ble-advertise-diagnosis/

set -e

SKILL_DIR=".claude/skills/ble-advertise-diagnosis"
SCRIPTS_DIR="$SKILL_DIR/scripts"
REFS_DIR="$SKILL_DIR/references"

# 分析相关脚本（不含 web UI 模块）
ANALYSIS_FILES=(
  "ble-diagnose.js"
  "hci-analyzer.js"
  "hci-decoder.js"
  "btsnoop-parser.js"
  "hcidump-parser.js"
)

echo "=== 同步分析脚本到 skill ==="

# 清空旧文件
rm -f "$SCRIPTS_DIR"/*.js "$SCRIPTS_DIR"/package.json

# 复制分析模块（js/ 目录下的文件已经使用 ./ 相对导入，无需修改路径）
for f in "${ANALYSIS_FILES[@]}"; do
  cp "js/$f" "$SCRIPTS_DIR/$f"
  echo "  复制 js/$f"
done

# 写入 package.json（确保 Node.js 以 ES module 模式运行）
echo '{"type":"module"}' > "$SCRIPTS_DIR/package.json"
echo "  写入 package.json"

# 同步 references
echo "=== 同步参考文档 ==="
rm -rf "$REFS_DIR"
cp -r "tools/references" "$REFS_DIR"
echo "  复制 tools/references/"

echo "=== 同步完成 ==="
echo "skill 目录: $SKILL_DIR/"
ls -la "$SCRIPTS_DIR/"
echo ""
ls -la "$REFS_DIR/"
