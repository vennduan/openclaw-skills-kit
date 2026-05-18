# 脚本输出协议规范

OpenClaw skill 脚本通过 **stdout 协议行**与 agent 通信。本规范定义协议行的格式、触发时机和 agent 行为，确保所有 skill 具有一致的接口。

---

## 协议行格式

每行一个事件，两种格式：

```
KEY=value          # 用于携带数据的事件
KEY: message       # 用于纯文本消息的事件
```

**规则：**
- 每行输出一个且仅一个协议事件
- 不在 stdout 混入调试信息（调试信息使用 `stderr`：`echo "debug" >&2`）
- 脚本必须实现超时退出，禁止无限轮询

---

## 标准协议行

### TASK_SUBMITTED

```
TASK_SUBMITTED: task_id=<id> mode=<mode>
```

| 字段 | 说明 |
|------|------|
| `task_id` | 外部系统返回的任务 ID |
| `mode` | `async`（异步轮询）或 `sync`（同步等待） |

**触发时机：** 任务成功提交到外部服务后立即输出。

**Agent 行为：** 告知用户任务已开始，进入等待/轮询状态。

---

### STATUS_UPDATE

```
STATUS_UPDATE: <message>
```

**触发时机：** 轮询过程中，每次获取到进度信息时输出。

**Agent 行为：** 立即将消息转发给用户，不缓存、不合并。

**示例：**
```
STATUS_UPDATE: 正在生成视频... (15s elapsed)
STATUS_UPDATE: 排队中，预计还需 2 分钟
```

---

### VIDEO_URL

```
VIDEO_URL=<url>
```

**触发时机：** 视频或媒体内容生成成功，获得可访问 URL 时输出。

**Agent 行为：** 提取 URL 并以可点击链接形式展示给用户。

---

### LOCAL_FILE

```
LOCAL_FILE=<absolute-path>
```

**触发时机：** 文件已成功下载至本地磁盘时输出。

**Agent 行为：** 告知用户文件的本地保存路径。

**示例：**
```
LOCAL_FILE=/Users/alice/Downloads/output-video-1234.mp4
```

---

### POLL_TIMEOUT

```
POLL_TIMEOUT: task_id=<id>
```

**触发时机：** 轮询超过设定的最大等待时间，仍未获得最终结果时输出。脚本随后应以 `exit 0` 退出（非错误，任务仍在运行）。

**Agent 行为：** 通知用户任务仍在后台运行，引导用户前往服务控制台查看进度。

---

### ERROR（stderr）

```
ERROR: <message>
```

输出到 **stderr**（`>&2`），非 stdout 协议行。

**触发时机：** 任何不可恢复的错误（API 返回错误码、必填参数缺失、网络失败等）。

**Agent 行为：** 展示错误信息，并根据上下文提供操作建议（检查 API key、重试、联系支持等）。

**示例：**
```bash
echo "ERROR: API returned 401 — check DOUBAO_API_KEY" >&2
exit 1
```

---

## 输出顺序示例

一个标准的异步任务 skill 脚本 stdout 输出序列：

```
TASK_SUBMITTED: task_id=abc123 mode=async
STATUS_UPDATE: 任务排队中...
STATUS_UPDATE: 正在生成... (10s elapsed)
STATUS_UPDATE: 正在生成... (20s elapsed)
VIDEO_URL=https://cdn.example.com/output/abc123.mp4
LOCAL_FILE=/Users/alice/Downloads/abc123.mp4
```

或超时场景：

```
TASK_SUBMITTED: task_id=abc123 mode=async
STATUS_UPDATE: 正在生成... (10s elapsed)
...
POLL_TIMEOUT: task_id=abc123
```

---

## 规范原则

1. **stdout 专用于协议行**：任何调试输出、curl verbose 输出、日志都必须重定向到 stderr
2. **必须实现超时**：使用循环计数或 `timeout` 命令控制最大等待时间，禁止 `while true` 无限循环
3. **超时是正常退出**：`POLL_TIMEOUT` 后用 `exit 0`，任务仍在外部运行，这不是错误
4. **错误用 stderr + exit 1**：脚本失败时向 stderr 写 `ERROR: ...`，退出码非 0
5. **每行一事件**：不输出多行合并的 JSON 块或 markdown，保持协议简单可解析

---

## 脚本模板

```bash
#!/usr/bin/env bash
set -euo pipefail

API_KEY="${MY_API_KEY:?Error: MY_API_KEY is not set}"
TIMEOUT_MS="${MY_TIMEOUT_MS:-300000}"
POLL_INTERVAL="${MY_POLL_INTERVAL:-5}"
MAX_POLLS=$(( TIMEOUT_MS / 1000 / POLL_INTERVAL ))

# Submit
RESPONSE=$(curl -sf -X POST "https://api.example.com/tasks" \
  -H "Authorization: Bearer $API_KEY" \
  -d "{\"input\": \"$1\"}")
TASK_ID=$(echo "$RESPONSE" | jq -r '.task_id')
echo "TASK_SUBMITTED: task_id=$TASK_ID mode=async"

# Poll
for i in $(seq 1 "$MAX_POLLS"); do
  sleep "$POLL_INTERVAL"
  STATUS_JSON=$(curl -sf "https://api.example.com/tasks/$TASK_ID" \
    -H "Authorization: Bearer $API_KEY")
  STATUS=$(echo "$STATUS_JSON" | jq -r '.status')
  echo "STATUS_UPDATE: Processing... ($((i * POLL_INTERVAL))s elapsed)"

  case "$STATUS" in
    completed)
      echo "VIDEO_URL=$(echo "$STATUS_JSON" | jq -r '.url')"
      exit 0
      ;;
    failed)
      echo "ERROR: $(echo "$STATUS_JSON" | jq -r '.error')" >&2
      exit 1
      ;;
  esac
done

echo "POLL_TIMEOUT: task_id=$TASK_ID"
exit 0
```

---

## 参见

- [Skill Anatomy](./skill-anatomy.md)
- [测试文档](./testing.md) — 如何验证协议行输出
- [示例：API Skill](./examples/api-skill.md)
