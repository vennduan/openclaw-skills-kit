# Getting Started

5 分钟内创建并发布你的第一个 OpenClaw skill。

---

## 安装 skill-kit CLI

```bash
npm install -g openclaw-skill-kit
```

验证安装：

```bash
skill-kit --version
```

---

## 创建 Skill 项目

```bash
skill-kit init my-skill
cd my-skill
```

生成的项目结构：

```
my-skill/
├── SKILL.md          # agent 行为定义（编辑这里）
├── _meta.json        # skill 元数据
├── README.md         # 面向用户的说明
├── scripts/
│   └── run.sh        # 执行脚本（编辑这里）
└── references/       # 可放 API 文档参考
```

---

## 开发流程

### 1. 定义 SKILL.md

打开 `SKILL.md`，按你的 skill 功能填写：

- `name`：唯一标识符（kebab-case）
- `description`：一句话描述
- `metadata.requires.env`：依赖的环境变量（如 API key）
- 正文：触发条件、参数收集规则、执行步骤、交付标准

```yaml
---
name: my-skill
description: 做某件很有用的事
metadata: {"requires":{"bins":["curl","jq"],"env":["MY_SERVICE_API_KEY"]},"primaryEnv":"MY_SERVICE_API_KEY"}
---

## 触发条件
当用户想要...

## 执行
调用 scripts/run.sh...
```

### 2. 实现 scripts/run.sh

脚本通过 stdout 协议行与 agent 通信：

```bash
#!/usr/bin/env bash
set -euo pipefail

API_KEY="${MY_SERVICE_API_KEY:?Error: MY_SERVICE_API_KEY is not set}"

# 提交任务
TASK_ID=$(curl -sf -X POST "https://api.example.com/tasks" \
  -H "Authorization: Bearer $API_KEY" \
  -d "{\"input\": \"$1\"}" | jq -r '.id')

echo "TASK_SUBMITTED: task_id=$TASK_ID mode=async"

# 轮询结果
for i in $(seq 1 60); do
  sleep 5
  STATUS=$(curl -sf "https://api.example.com/tasks/$TASK_ID" \
    -H "Authorization: Bearer $API_KEY" | jq -r '.status')
  echo "STATUS_UPDATE: 正在处理... (${i}0s elapsed)"

  if [[ "$STATUS" == "completed" ]]; then
    RESULT=$(curl -sf "https://api.example.com/tasks/$TASK_ID" \
      -H "Authorization: Bearer $API_KEY" | jq -r '.result_url')
    echo "VIDEO_URL=$RESULT"
    exit 0
  fi
done

echo "POLL_TIMEOUT: task_id=$TASK_ID"
```

### 3. 设置环境变量

```bash
export MY_SERVICE_API_KEY="your-api-key-here"
```

### 4. 本地测试

```bash
# 运行测试套件（验证协议行输出）
skill-kit test

# dry-run 模式（不调用外部 API，仅验证参数拼装）
skill-kit test --dry-run
```

### 5. 检查规范

```bash
skill-kit lint
```

lint 会检查：
- SKILL.md frontmatter 必填字段
- `_meta.json` 格式与版本号
- 脚本文件执行权限
- `requires.env` 与 `_meta.json` 一致性

### 6. 发布到 ClawHub

```bash
# 先更新版本号（编辑 _meta.json 中的 version 字段）

skill-kit publish
```

发布前会输出确认 checklist：
- [ ] SKILL.md 有完整的交付标准定义
- [ ] 环境变量在 `_meta.json` 的 `requires.env` 中声明
- [ ] 脚本有执行权限（`chmod +x`）
- [ ] README 说明如何获取 API key

确认后自动打包并推送至 ClawHub。

---

## 接下来

- [核心概念](./concepts.md) — 深入理解 skill 的工作原理
- [Skill Anatomy](./skill-anatomy.md) — 每个文件的完整说明
- [脚本输出协议](./scripting-protocol.md) — 协议行完整规范
- [示例：最简 Skill](./examples/minimal-skill.md)
- [示例：调用外部 API](./examples/api-skill.md)
- [CLI 参考](./cli.md)
