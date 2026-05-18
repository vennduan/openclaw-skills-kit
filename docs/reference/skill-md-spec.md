# SKILL.md 完整字段规范

`SKILL.md` 是每个 OpenClaw skill 的核心文件，供 agent 读取以理解 skill 的行为流程、参数规则和交付标准。文件由两部分组成：**frontmatter**（YAML 元数据）和**正文**（自然语言指令）。

---

## Frontmatter 字段

```yaml
---
name: <string>
description: <string>
homepage: <string>         # 可选
metadata: <object>         # 可选
---
```

### 字段详情

| 字段 | 类型 | 必填 | 说明 |
|------|------|:----:|------|
| `name` | string | ✅ | skill 唯一标识符，使用 kebab-case（如 `video-gen`）。对应 ClawHub 上的 slug。 |
| `description` | string | ✅ | 一句话描述 skill 的用途。agent 加载时展示给用户，应简洁明确（建议 ≤ 80 字符）。 |
| `homepage` | string | — | 项目主页或文档链接（URL）。用于 ClawHub 展示页和 README。 |
| `metadata` | object | — | 扩展元数据，详见下方 `metadata` 结构说明。 |

---

## metadata 结构

`metadata` 是可选的扩展对象，序列化为 JSON 字符串内嵌在 YAML 中：

```yaml
metadata: {"requires":{"bins":["jq","curl"],"env":["MY_API_KEY"]},"primaryEnv":"MY_API_KEY"}
```

### metadata 子字段

| 子字段 | 类型 | 说明 |
|--------|------|------|
| `requires.bins` | string[] | 脚本运行依赖的系统命令（如 `jq`、`curl`、`ffmpeg`）。`skill-kit lint` 会检查这些命令是否存在。 |
| `requires.env` | string[] | 脚本运行依赖的环境变量名列表（如 `["MY_API_KEY"]`）。必须与 `_meta.json` 中的声明一致。 |
| `primaryEnv` | string | 最主要的环境变量（通常是 API key）。用于在缺少凭证时给用户明确提示。 |

---

## 正文（指令区）

frontmatter 之后的 Markdown 正文是给 agent 的自然语言指令，通常包含：

1. **触发条件** — 何时调用此 skill
2. **参数收集规则** — 需要向用户获取哪些信息
3. **执行步骤** — 如何调用脚本，如何处理输出协议行
4. **交付标准** — 成功的定义，向用户呈现什么结果

---

## 完整示例

```yaml
---
name: doubao-video
description: 使用豆包 API 根据文本提示生成短视频
homepage: https://github.com/example/doubao-video-skill
metadata: {"requires":{"bins":["curl","jq"],"env":["DOUBAO_API_KEY"]},"primaryEnv":"DOUBAO_API_KEY"}
---

## 触发条件

当用户要求生成视频、制作短片或将文字转为视频时触发此 skill。

## 参数收集

在调用脚本前，向用户确认以下信息：
- **prompt**：视频描述文本（必填）
- **duration**：视频时长，默认 5 秒

## 执行

调用 `scripts/generate.sh`，传入参数：
\`\`\`
./scripts/generate.sh "$prompt" "$duration"
\`\`\`

监听 stdout 协议行：
- `TASK_SUBMITTED`: 告知用户任务已提交，正在生成
- `STATUS_UPDATE`: 实时转发进度给用户
- `VIDEO_URL=<url>`: 展示视频链接
- `POLL_TIMEOUT`: 引导用户去控制台查看

## 交付标准

成功：向用户展示可访问的视频链接，并告知本地保存路径（如有）。
失败：展示 ERROR 内容并建议检查 API key 或网络连接。
```

---

## 参见

- [_meta.json 字段规范](./meta-json-spec.md)
- [环境变量命名约定](./env-conventions.md)
- [脚本输出协议规范](../scripting-protocol.md)
