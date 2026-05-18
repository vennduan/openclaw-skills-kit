# 示例：调用外部 REST API 的 Skill

演示调用外部异步 REST API 的标准模式：API key 注入、异步任务轮询（submit → poll → deliver）、统一错误处理。

---

## 场景

调用视频生成 API，提交任务后轮询直到完成，返回视频 URL 并下载到本地。

---

## SKILL.md

```markdown
---
name: doubao-video
description: 使用豆包视频生成 API 将文本描述转换为短视频
homepage: https://github.com/example/doubao-video
metadata: {"requires":{"bins":["curl","jq"],"env":["DOUBAO_API_KEY"]},"primaryEnv":"DOUBAO_API_KEY"}
---

## 触发条件

当用户要求"生成视频"、"制作短片"或"将文字转为视频"时触发。

## 参数收集

运行脚本前，向用户确认：
- **prompt**：视频描述文本（必填，建议 10-200 字）
- **duration**：视频时长，单位秒（可选，默认 5，范围 3-30）
- **ratio**：画面比例（可选，默认 16:9，可选 9:16 / 1:1）

## 执行

```bash
./scripts/generate.sh "$prompt" "$duration" "$ratio"
```

监听 stdout 协议行：
- `TASK_SUBMITTED`: 确认任务已提交，告知用户等待约 N 分钟
- `STATUS_UPDATE`: 实时转发生成进度
- `VIDEO_URL=<url>`: 以可点击链接展示视频
- `LOCAL_FILE=<path>`: 告知视频已保存到本地路径
- `POLL_TIMEOUT`: 引导用户前往豆包控制台查看

## 交付标准

成功：展示视频 URL（可在浏览器直接播放）和本地文件路径（如已下载）。
失败：展示 ERROR 信息，建议用户检查 DOUBAO_API_KEY 或网络连接。
```

---

## scripts/generate.sh

```bash
#!/usr/bin/env bash
# doubao-video — 异步 API 调用标准模式
set -euo pipefail

# ── 参数 ─────────────────────────────────────────────────────────────────────
PROMPT="${1:?Error: prompt is required}"
DURATION="${2:-5}"
RATIO="${3:-16:9}"

# ── 环境变量 ──────────────────────────────────────────────────────────────────
API_KEY="${DOUBAO_API_KEY:?Error: DOUBAO_API_KEY is not set. Get yours at https://console.doubao.com}"
API_BASE="${DOUBAO_API_BASE:-https://api.doubao.com/v1}"
OUTPUT_DIR="${DOUBAO_OUTPUT_DIR:-$HOME/Downloads}"
TIMEOUT_MS="${DOUBAO_TIMEOUT_MS:-300000}"
POLL_INTERVAL="${DOUBAO_POLL_INTERVAL:-10}"

# ── Dry-run 模式 ──────────────────────────────────────────────────────────────
if [[ "${DRY_RUN:-0}" == "1" ]]; then
  echo "DRY_RUN: prompt='$PROMPT' duration=$DURATION ratio=$RATIO" >&2
  echo "TASK_SUBMITTED: task_id=dry-run-task mode=async"
  exit 0
fi

# ── 参数验证 ──────────────────────────────────────────────────────────────────
if (( DURATION < 3 || DURATION > 30 )); then
  echo "ERROR: duration must be between 3 and 30 seconds (got: $DURATION)" >&2
  exit 1
fi

case "$RATIO" in
  16:9|9:16|1:1) ;;
  *) echo "ERROR: ratio must be 16:9, 9:16, or 1:1 (got: $RATIO)" >&2; exit 1 ;;
esac

# ── 1. 提交任务 ────────────────────────────────────────────────────────────────
echo "Submitting task to Doubao API..." >&2

SUBMIT_RESPONSE=$(curl -sf -X POST "$API_BASE/videos/generate" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  --max-time 30 \
  -d "$(jq -n \
    --arg prompt "$PROMPT" \
    --argjson duration "$DURATION" \
    --arg ratio "$RATIO" \
    '{prompt: $prompt, duration: $duration, aspect_ratio: $ratio}')" \
  || { echo "ERROR: Failed to submit task (check network or API key)" >&2; exit 1; })

TASK_ID=$(echo "$SUBMIT_RESPONSE" | jq -r '.task_id // empty')
if [[ -z "$TASK_ID" ]]; then
  echo "ERROR: API did not return task_id. Response: $(echo "$SUBMIT_RESPONSE" | jq -c .)" >&2
  exit 1
fi

echo "TASK_SUBMITTED: task_id=$TASK_ID mode=async"

# ── 2. 轮询结果 ────────────────────────────────────────────────────────────────
MAX_POLLS=$(( TIMEOUT_MS / 1000 / POLL_INTERVAL ))
echo "Polling every ${POLL_INTERVAL}s, max ${MAX_POLLS} attempts..." >&2

for i in $(seq 1 "$MAX_POLLS"); do
  sleep "$POLL_INTERVAL"
  ELAPSED=$(( i * POLL_INTERVAL ))

  STATUS_JSON=$(curl -sf "$API_BASE/videos/$TASK_ID" \
    -H "Authorization: Bearer $API_KEY" \
    --max-time 15 \
    || { echo "STATUS_UPDATE: 网络请求失败，重试中... (${ELAPSED}s elapsed)"; continue; })

  STATUS=$(echo "$STATUS_JSON" | jq -r '.status // "unknown"')
  PROGRESS=$(echo "$STATUS_JSON" | jq -r '.progress // ""')

  if [[ -n "$PROGRESS" ]]; then
    echo "STATUS_UPDATE: 生成中 ${PROGRESS}%... (${ELAPSED}s elapsed)"
  else
    echo "STATUS_UPDATE: 状态: $STATUS (${ELAPSED}s elapsed)"
  fi

  case "$STATUS" in
    completed|succeeded)
      VIDEO_URL=$(echo "$STATUS_JSON" | jq -r '.video_url // .result_url // empty')
      if [[ -z "$VIDEO_URL" ]]; then
        echo "ERROR: Task completed but no video URL in response" >&2
        exit 1
      fi

      echo "VIDEO_URL=$VIDEO_URL"

      # 尝试下载到本地
      mkdir -p "$OUTPUT_DIR"
      LOCAL_PATH="$OUTPUT_DIR/doubao-${TASK_ID}.mp4"
      if curl -sf -o "$LOCAL_PATH" --max-time 120 "$VIDEO_URL" 2>/dev/null; then
        echo "LOCAL_FILE=$LOCAL_PATH"
      else
        echo "Download to local failed (video URL still valid)" >&2
      fi
      exit 0
      ;;

    failed|error)
      ERROR_MSG=$(echo "$STATUS_JSON" | jq -r '.error.message // .error // "Unknown error"')
      ERROR_CODE=$(echo "$STATUS_JSON" | jq -r '.error.code // ""')
      if [[ -n "$ERROR_CODE" ]]; then
        echo "ERROR: [$ERROR_CODE] $ERROR_MSG" >&2
      else
        echo "ERROR: $ERROR_MSG" >&2
      fi
      exit 1
      ;;

    pending|processing|running|queued)
      # 继续轮询
      ;;

    *)
      echo "Unknown status: $STATUS" >&2
      ;;
  esac
done

# ── 3. 超时 ────────────────────────────────────────────────────────────────────
echo "POLL_TIMEOUT: task_id=$TASK_ID"
exit 0
```

---

## _meta.json

```json
{
  "slug": "doubao-video",
  "version": "1.0.0",
  "author": "example-org",
  "license": "MIT",
  "requires": {
    "bins": ["curl", "jq"],
    "env": ["DOUBAO_API_KEY"]
  }
}
```

---

## 关键模式说明

### API key 注入
通过 `${DOUBAO_API_KEY:?Error: ...}` 语法：若变量未设置则立即输出错误并退出，错误信息对用户友好（含获取 key 的引导）。

### 异步轮询（submit → poll → deliver）
1. **Submit**：单次 POST 请求，立即获得 `task_id`
2. **Poll**：循环 GET 请求，每次输出 `STATUS_UPDATE`
3. **Deliver**：获得结果后输出 `VIDEO_URL`，可选下载并输出 `LOCAL_FILE`

### 错误码统一处理
- 网络失败：不直接 `exit 1`，而是输出 `STATUS_UPDATE` 后继续轮询
- API 业务错误：提取 `error.code` 和 `error.message`，一并输出到 stderr
- 空结果：显式检查 `VIDEO_URL` 是否为空，避免静默失败

---

## 参见

- [脚本输出协议](../scripting-protocol.md)
- [环境变量约定](../reference/env-conventions.md)
- [本地测试](../testing.md)
