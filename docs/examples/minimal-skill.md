# 示例：最简 Skill

最小化的 OpenClaw skill，演示三件套的标准结构：SKILL.md、脚本、_meta.json。

---

## 场景

将一段文本提交给外部 API 处理，等待结果 URL。

---

## SKILL.md

```markdown
---
name: echo-skill
description: 将用户的文本提交给 Echo API 并返回处理后的结果
metadata: {"requires":{"bins":["curl","jq"],"env":["ECHO_API_KEY"]},"primaryEnv":"ECHO_API_KEY"}
---

## 触发条件

当用户要求"处理文本"或"提交到 Echo"时触发。

## 参数收集

运行脚本前，向用户确认：
- **text**：要处理的文本内容（必填）

## 执行

```bash
./scripts/run.sh "$text"
```

监听 stdout 协议行：
- `TASK_SUBMITTED`: 告知用户任务已提交
- `STATUS_UPDATE`: 实时转发进度
- `VIDEO_URL`: 展示结果链接

## 交付标准

成功：展示结果 URL，用户可直接访问。
失败：展示 ERROR 内容并建议检查 API key。
```

---

## scripts/run.sh

```bash
#!/usr/bin/env bash
# echo-skill — 最简 skill 脚本
set -euo pipefail

# ── 参数 ─────────────────────────────────────────────────────────────────────
TEXT="${1:?Error: text argument is required}"

# ── 环境变量 ──────────────────────────────────────────────────────────────────
API_KEY="${ECHO_API_KEY:?Error: ECHO_API_KEY is not set}"

# ── Dry-run 支持 ──────────────────────────────────────────────────────────────
if [[ "${DRY_RUN:-0}" == "1" ]]; then
  echo "TASK_SUBMITTED: task_id=dry-run mode=async"
  exit 0
fi

# ── 提交任务 ──────────────────────────────────────────────────────────────────
RESPONSE=$(curl -sf -X POST "https://api.echo-service.example.com/process" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"text\": $(echo "$TEXT" | jq -Rs .)}")

TASK_ID=$(echo "$RESPONSE" | jq -r '.task_id')
echo "TASK_SUBMITTED: task_id=$TASK_ID mode=async"

# ── 轮询结果 ──────────────────────────────────────────────────────────────────
TIMEOUT_MS="${ECHO_TIMEOUT_MS:-60000}"
MAX_POLLS=$(( TIMEOUT_MS / 1000 / 5 ))

for i in $(seq 1 "$MAX_POLLS"); do
  sleep 5
  STATUS_JSON=$(curl -sf "https://api.echo-service.example.com/tasks/$TASK_ID" \
    -H "Authorization: Bearer $API_KEY")
  STATUS=$(echo "$STATUS_JSON" | jq -r '.status')
  echo "STATUS_UPDATE: 处理中... ($((i * 5))s elapsed)"

  case "$STATUS" in
    completed)
      RESULT_URL=$(echo "$STATUS_JSON" | jq -r '.result_url')
      echo "VIDEO_URL=$RESULT_URL"
      exit 0
      ;;
    failed)
      echo "ERROR: $(echo "$STATUS_JSON" | jq -r '.error // "unknown error"')" >&2
      exit 1
      ;;
  esac
done

echo "POLL_TIMEOUT: task_id=$TASK_ID"
exit 0
```

---

## _meta.json

```json
{
  "slug": "echo-skill",
  "version": "0.1.0",
  "author": "your-name",
  "license": "MIT",
  "requires": {
    "bins": ["curl", "jq"],
    "env": ["ECHO_API_KEY"]
  }
}
```

---

## skill-tests.json

```json
{
  "tests": [
    {
      "name": "dry-run 参数验证",
      "args": ["Hello, world!"],
      "env": { "ECHO_API_KEY": "test-key" },
      "dryRun": true,
      "expect": ["TASK_SUBMITTED"],
      "exitCode": 0
    },
    {
      "name": "缺少文本参数",
      "args": [],
      "env": { "ECHO_API_KEY": "test-key" },
      "exitCode": 1
    },
    {
      "name": "缺少 API key",
      "args": ["test text"],
      "exitCode": 1
    }
  ]
}
```

---

## 测试运行

```bash
export ECHO_API_KEY="your-key"
skill-kit test --dry-run
```

---

## 参见

- [核心概念](../concepts.md)
- [脚本输出协议](../scripting-protocol.md)
- [本地测试](../testing.md)
