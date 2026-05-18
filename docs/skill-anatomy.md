# Skill Anatomy

每个 OpenClaw skill 是一个独立目录，包含以下标准文件。本文说明各文件的作用和规范要求。

---

## 标准目录结构

```
my-skill/
├── SKILL.md          # agent 行为定义（必须）
├── _meta.json        # skill 元数据（必须）
├── README.md         # 面向用户的说明（必须）
├── scripts/          # 执行脚本目录（必须）
│   └── run.sh        # 主脚本（至少一个）
└── references/       # API 文档参考（可选）
    └── api-docs.md
```

---

## 文件详解

### SKILL.md — Agent 的说明书

| 属性 | 说明 |
|------|------|
| **读取者** | OpenClaw agent（Claude） |
| **格式** | YAML frontmatter + Markdown 正文 |
| **必须** | 是 |

SKILL.md 是 skill 的核心文件。Agent 读取此文件后知道何时触发、如何与用户交互、如何调用脚本、如何呈现结果。

正文通常包含以下节：
- **触发条件**：何时应该使用此 skill
- **参数收集**：需要向用户确认的信息
- **执行**：脚本调用方式和协议行处理
- **交付标准**：成功/失败的定义

完整字段规范见 [SKILL.md 规范](./reference/skill-md-spec.md)。

---

### _meta.json — 机器可读元数据

| 属性 | 说明 |
|------|------|
| **读取者** | `skill-kit` CLI、ClawHub 平台 |
| **格式** | JSON |
| **必须** | 是 |

供 lint、publish 工具和 ClawHub 使用。包含 slug、版本号、依赖声明等。

```json
{
  "slug": "my-skill",
  "version": "1.0.0",
  "requires": {
    "bins": ["curl", "jq"],
    "env": ["MY_API_KEY"]
  }
}
```

完整字段规范见 [_meta.json 规范](./reference/meta-json-spec.md)。

---

### scripts/*.sh — 执行脚本

| 属性 | 说明 |
|------|------|
| **执行者** | 本地 shell |
| **格式** | Bash（推荐）或其他可执行脚本 |
| **必须** | 是（至少一个） |
| **权限** | 必须有执行权限（`chmod +x`） |

脚本负责所有与外部世界的实际交互：调用 API、处理文件、轮询状态。脚本通过 stdout 协议行向 agent 汇报进度和结果。

**规范要求：**
- 脚本头部必须有 shebang（`#!/usr/bin/env bash`）
- 使用 `set -euo pipefail` 保证错误时立即退出
- 必要环境变量用 `:?` 语法在未设置时立即报错
- stdout 只输出协议行，调试信息写 stderr（`>&2`）
- 必须实现超时，禁止无限轮询

协议行格式详见 [脚本输出协议](./scripting-protocol.md)。

---

### references/*.md — API 文档参考

| 属性 | 说明 |
|------|------|
| **读取者** | Agent（可选加载）、开发者 |
| **格式** | Markdown |
| **必须** | 否 |

存放外部服务的 API 参数参考、错误码说明、示例请求等。Agent 在需要时可加载这些文件作为上下文。

---

### README.md — 用户说明

| 属性 | 说明 |
|------|------|
| **读取者** | 终端用户、ClawHub 页面访客 |
| **格式** | Markdown |
| **必须** | 是（发布前） |

面向使用者的安装和配置说明，必须包含：
- 依赖工具的安装方式
- 如何获取并配置 API key
- 环境变量配置示例

---

## 文件检查清单

发布前确认：

- [ ] `SKILL.md`：frontmatter 完整，正文含触发条件、参数、执行步骤和交付标准
- [ ] `_meta.json`：slug、version（semver）、requires.env 已填写
- [ ] `scripts/*.sh`：有执行权限，实现超时，stdout 只含协议行
- [ ] `README.md`：说明如何获取 API key，含环境变量配置示例

---

## 参见

- [SKILL.md 规范](./reference/skill-md-spec.md)
- [_meta.json 规范](./reference/meta-json-spec.md)
- [脚本输出协议](./scripting-protocol.md)
- [环境变量约定](./reference/env-conventions.md)
