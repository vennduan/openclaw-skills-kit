# 核心概念

本文介绍 OpenClaw skill 的核心模型，帮助你在动手开发前建立完整的心智模型。

---

## Skill 的本质

一个 OpenClaw skill 由两部分组成：

```
my-skill/
├── SKILL.md       ← agent 的行为说明书
├── _meta.json     ← 机器可读的元数据
├── scripts/       ← shell 执行脚本
└── references/    ← 可选的 API 文档参考
```

**SKILL.md** 是给 agent（Claude）读的自然语言指令。它定义 agent 应何时触发此 skill、如何与用户交互、如何调用脚本、以及如何呈现结果。

**scripts/** 是实际执行逻辑的 shell 脚本，负责调用外部 API、处理文件、轮询状态等操作。脚本通过标准化的 stdout 协议行与 agent 通信。

这种分工的好处是：agent 专注于用户交互和意图理解，脚本专注于与外部世界的集成。两者通过协议接口解耦，各自可以独立演进。

---

## SKILL.md — Agent 的说明书

SKILL.md 使用 YAML frontmatter 声明元数据，正文用自然语言描述行为流程：

```yaml
---
name: doubao-video
description: 使用豆包 API 生成短视频
metadata: {"requires":{"env":["DOUBAO_API_KEY"]},"primaryEnv":"DOUBAO_API_KEY"}
---

## 触发条件
当用户要求生成视频时触发...

## 执行
调用 scripts/generate.sh，监听协议行...
```

Agent 读取 SKILL.md 后，知道：
- 什么时候该用这个 skill
- 需要先向用户收集什么参数
- 如何调用脚本并解读输出
- 什么算成功，什么算失败

完整字段说明见 [SKILL.md 规范](./reference/skill-md-spec.md)。

---

## 脚本输出协议

脚本通过 stdout 向 agent 发送结构化事件，格式为 `KEY=value` 或 `KEY: message`，每行一个事件：

| 协议行 | 含义 |
|--------|------|
| `TASK_SUBMITTED: task_id=<id> mode=<mode>` | 异步任务已提交 |
| `STATUS_UPDATE: <message>` | 进度更新，agent 实时转发给用户 |
| `VIDEO_URL=<url>` | 视频生成成功，包含结果 URL |
| `LOCAL_FILE=<path>` | 文件已下载到本地，包含路径 |
| `POLL_TIMEOUT: task_id=<id>` | 轮询超时，引导用户手动查看 |
| `ERROR: <message>` (stderr) | 任何错误通过 stderr 输出 |

**关键原则：**
- stdout 只输出协议行，调试信息用 `>&2` 输出到 stderr
- 脚本必须实现超时退出（不能无限轮询）
- 每行一个事件，格式严格遵循规范

详细协议规范见 [脚本输出协议](./scripting-protocol.md)。

---

## 环境变量约定

所有配置（API key、输出路径、端点等）通过环境变量传入脚本，遵循统一命名格式：

| 用途 | 格式 | 示例 |
|------|------|------|
| API Key | `<SERVICE>_API_KEY` | `DOUBAO_API_KEY` |
| 输出目录 | `<SERVICE>_OUTPUT_DIR` | `DOUBAO_OUTPUT_DIR` |
| 端点覆盖 | `<SERVICE>_API_BASE` | `DOUBAO_API_BASE` |

规范详见 [环境变量命名约定](./reference/env-conventions.md)。

---

## 工具链总览

```
skill-kit init    →  生成项目骨架
skill-kit dev     →  watch 模式本地开发
skill-kit test    →  模拟 agent 调用脚本，验证协议行
skill-kit lint    →  检查 SKILL.md、_meta.json、脚本权限
skill-kit publish →  打包并发布到 ClawHub
```

---

## 参见

- [SKILL.md 规范](./reference/skill-md-spec.md)
- [_meta.json 规范](./reference/meta-json-spec.md)
- [环境变量约定](./reference/env-conventions.md)
- [脚本输出协议](./scripting-protocol.md)
