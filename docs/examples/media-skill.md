# 示例：处理文件/媒体的 Skill

演示下载和保存媒体文件的标准模式：本地文件路径处理、输出目录配置、macOS/Linux 跨平台兼容。

---

## 场景

从 URL 下载媒体文件（图片、视频、音频）到本地，支持自定义输出目录，并在完成后用系统默认应用打开文件。

---

## SKILL.md

```markdown
---
name: media-downloader
description: 从 URL 下载媒体文件到本地，支持图片、视频、音频格式
metadata: {"requires":{"bins":["curl","file"],"env":[]},"primaryEnv":""}
---

## 触发条件

当用户提供一个媒体文件 URL 并要求下载时触发。

## 参数收集

运行脚本前确认：
- **url**：媒体文件 URL（必填）
- **filename**：保存的文件名（可选，默认从 URL 推断）

## 执行

```bash
./scripts/download.sh "$url" "$filename"
```

- `LOCAL_FILE=<path>`: 告知下载完成的文件路径

## 交付标准

成功：告知用户文件已保存到本地路径，文件可直接打开。
失败：显示错误原因（URL 无效、磁盘空间不足、格式不支持等）。
```

---

## scripts/download.sh

```bash
#!/usr/bin/env bash
# media-downloader — 文件下载标准模式（macOS/Linux 兼容）
set -euo pipefail

# ── 参数 ─────────────────────────────────────────────────────────────────────
URL="${1:?Error: url is required}"
FILENAME="${2:-}"

# ── 环境变量 ──────────────────────────────────────────────────────────────────
OUTPUT_DIR="${MEDIA_OUTPUT_DIR:-}"
TIMEOUT_SEC="${MEDIA_TIMEOUT_SEC:-120}"

# ── 跨平台：确定默认输出目录 ──────────────────────────────────────────────────
if [[ -z "$OUTPUT_DIR" ]]; then
  case "$(uname -s)" in
    Darwin)
      OUTPUT_DIR="$HOME/Downloads"
      ;;
    Linux)
      # 尝试 XDG 标准，回退到 ~/Downloads
      OUTPUT_DIR="${XDG_DOWNLOAD_DIR:-$HOME/Downloads}"
      ;;
    *)
      OUTPUT_DIR="$HOME/Downloads"
      ;;
  esac
fi

# ── Dry-run 模式 ──────────────────────────────────────────────────────────────
if [[ "${DRY_RUN:-0}" == "1" ]]; then
  echo "DRY_RUN: url='$URL' output_dir='$OUTPUT_DIR'" >&2
  echo "LOCAL_FILE=$OUTPUT_DIR/dry-run-output.mp4"
  exit 0
fi

# ── URL 基本验证 ───────────────────────────────────────────────────────────────
if [[ ! "$URL" =~ ^https?:// ]]; then
  echo "ERROR: URL must start with http:// or https:// (got: $URL)" >&2
  exit 1
fi

# ── 推断文件名 ────────────────────────────────────────────────────────────────
if [[ -z "$FILENAME" ]]; then
  # 从 URL 提取文件名，去掉查询参数
  FILENAME=$(basename "${URL%%\?*}")

  # 确保有扩展名（若 URL 没有，先下载后再探测类型）
  if [[ "$FILENAME" != *.* ]]; then
    FILENAME="media-$(date +%Y%m%d-%H%M%S)"
    DETECT_EXT=true
  else
    DETECT_EXT=false
  fi
fi

# ── 确保输出目录存在 ───────────────────────────────────────────────────────────
mkdir -p "$OUTPUT_DIR"

LOCAL_PATH="$OUTPUT_DIR/$FILENAME"

# ── 下载文件 ──────────────────────────────────────────────────────────────────
echo "STATUS_UPDATE: 正在下载..."
echo "Downloading: $URL" >&2

HTTP_CODE=$(curl -sf \
  --max-time "$TIMEOUT_SEC" \
  --location \
  --write-out "%{http_code}" \
  --output "$LOCAL_PATH" \
  "$URL" 2>/dev/null || echo "000")

if [[ "$HTTP_CODE" == "000" ]]; then
  echo "ERROR: Download failed — network error or timeout (${TIMEOUT_SEC}s)" >&2
  rm -f "$LOCAL_PATH"
  exit 1
fi

if (( HTTP_CODE >= 400 )); then
  echo "ERROR: Download failed — HTTP $HTTP_CODE for $URL" >&2
  rm -f "$LOCAL_PATH"
  exit 1
fi

# ── 自动检测并修正扩展名（当 URL 无扩展名时） ──────────────────────────────────
if [[ "${DETECT_EXT:-false}" == "true" ]] && command -v file &>/dev/null; then
  MIME=$(file --mime-type -b "$LOCAL_PATH")
  case "$MIME" in
    video/mp4)           EXT=mp4 ;;
    video/quicktime)     EXT=mov ;;
    video/webm)          EXT=webm ;;
    image/jpeg)          EXT=jpg ;;
    image/png)           EXT=png ;;
    image/gif)           EXT=gif ;;
    image/webp)          EXT=webp ;;
    audio/mpeg)          EXT=mp3 ;;
    audio/wav)           EXT=wav ;;
    application/pdf)     EXT=pdf ;;
    *)                   EXT=bin ;;
  esac
  RENAMED="$LOCAL_PATH.$EXT"
  mv "$LOCAL_PATH" "$RENAMED"
  LOCAL_PATH="$RENAMED"
  echo "Detected MIME type: $MIME → .$EXT" >&2
fi

# ── 输出本地路径（协议行） ────────────────────────────────────────────────────
FILE_SIZE=$(wc -c < "$LOCAL_PATH" | tr -d ' ')
echo "Download complete: ${FILE_SIZE} bytes" >&2
echo "LOCAL_FILE=$LOCAL_PATH"

# ── 可选：用系统应用打开文件（仅桌面环境） ───────────────────────────────────
if [[ "${MEDIA_AUTO_OPEN:-0}" == "1" ]]; then
  case "$(uname -s)" in
    Darwin) open "$LOCAL_PATH" ;;
    Linux)  xdg-open "$LOCAL_PATH" 2>/dev/null || true ;;
  esac
fi

exit 0
```

---

## _meta.json

```json
{
  "slug": "media-downloader",
  "version": "1.0.0",
  "author": "example-org",
  "license": "MIT",
  "requires": {
    "bins": ["curl", "file"],
    "env": []
  }
}
```

---

## 跨平台处理要点

| 场景 | macOS | Linux |
|------|-------|-------|
| 默认下载目录 | `~/Downloads` | `$XDG_DOWNLOAD_DIR` 或 `~/Downloads` |
| 文件类型检测 | `file --mime-type` | `file --mime-type`（需安装 `file`） |
| 自动打开文件 | `open <path>` | `xdg-open <path>` |
| 目录创建 | `mkdir -p` | `mkdir -p` |

---

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `MEDIA_OUTPUT_DIR` | 系统 Downloads 目录 | 文件保存目录 |
| `MEDIA_TIMEOUT_SEC` | `120` | 下载超时（秒） |
| `MEDIA_AUTO_OPEN` | `0` | 下载后自动打开文件（`1` 开启） |

---

## skill-tests.json

```json
{
  "tests": [
    {
      "name": "dry-run 路径验证",
      "args": ["https://example.com/video.mp4"],
      "dryRun": true,
      "expect": ["LOCAL_FILE"],
      "exitCode": 0
    },
    {
      "name": "缺少 URL 参数",
      "args": [],
      "exitCode": 1
    },
    {
      "name": "无效 URL 格式",
      "args": ["not-a-url"],
      "exitCode": 1
    }
  ]
}
```

---

## 参见

- [脚本输出协议](../scripting-protocol.md)
- [环境变量约定](../reference/env-conventions.md)
- [示例：调用外部 API](./api-skill.md)
