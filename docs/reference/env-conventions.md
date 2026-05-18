# 环境变量命名约定

OpenClaw skill 使用环境变量传递 API 凭证、输出路径等配置。统一的命名约定使得用户能快速识别变量用途，也便于工具自动化检测。

---

## 基本规则

- **全大写**，单词间用**下划线**分隔
- **服务名前缀**：以集成的服务或 skill 名称作为前缀
- 服务名取简写或官方缩写（如 `DOUBAO`、`OPENAI`、`REPLICATE`）

---

## 标准命名格式

| 用途 | 命名格式 | 示例 |
|------|---------|------|
| API Key | `<SERVICE>_API_KEY` | `DOUBAO_API_KEY`、`OPENAI_API_KEY` |
| 输出目录 | `<SERVICE>_OUTPUT_DIR` | `DOUBAO_OUTPUT_DIR`、`REPLICATE_OUTPUT_DIR` |
| API 端点覆盖 | `<SERVICE>_API_BASE` | `DOUBAO_API_BASE`、`OPENAI_API_BASE` |
| 模型选择 | `<SERVICE>_MODEL` | `OPENAI_MODEL`、`REPLICATE_MODEL` |
| 超时设置（毫秒） | `<SERVICE>_TIMEOUT_MS` | `DOUBAO_TIMEOUT_MS` |
| 轮询间隔（秒） | `<SERVICE>_POLL_INTERVAL` | `DOUBAO_POLL_INTERVAL` |

---

## 默认值约定

当环境变量未设置时，脚本应使用合理的默认值，并在文档中明确说明：

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `<SERVICE>_OUTPUT_DIR` | `~/Downloads` | 文件下载目录 |
| `<SERVICE>_TIMEOUT_MS` | `300000` | 5 分钟超时 |
| `<SERVICE>_POLL_INTERVAL` | `5` | 每 5 秒轮询一次 |

---

## 在 _meta.json 中声明

所有运行时必需的环境变量必须在 `_meta.json` 的 `requires.env` 中声明：

```json
{
  "requires": {
    "env": ["DOUBAO_API_KEY"]
  }
}
```

可选变量（有默认值的）无需在 `requires.env` 中声明，但应在 `README.md` 和 `SKILL.md` 中说明其用途和默认值。

---

## 在脚本中使用

```bash
#!/usr/bin/env bash
set -euo pipefail

# 必填变量 — 未设置时立即退出
API_KEY="${DOUBAO_API_KEY:?Error: DOUBAO_API_KEY is not set}"

# 可选变量 — 提供默认值
OUTPUT_DIR="${DOUBAO_OUTPUT_DIR:-$HOME/Downloads}"
TIMEOUT_MS="${DOUBAO_TIMEOUT_MS:-300000}"
API_BASE="${DOUBAO_API_BASE:-https://api.doubao.com}"
```

---

## 用户配置指引

在 `README.md` 中应指导用户配置环境变量：

```bash
# 永久配置（添加到 ~/.bashrc 或 ~/.zshrc）
export DOUBAO_API_KEY="your-api-key-here"

# 临时配置（仅当前终端会话）
DOUBAO_API_KEY="your-api-key-here" skill-kit test
```

---

## 参见

- [SKILL.md 字段规范](./skill-md-spec.md)
- [_meta.json 字段规范](./meta-json-spec.md)
