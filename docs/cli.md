# CLI 参考

`skill-kit` 是 OpenClaw skill 开发的命令行工具。

---

## 安装

```bash
npm install -g openclaw-skill-kit
```

---

## 全局选项

```
skill-kit --version    显示版本号
skill-kit --help       显示帮助信息
```

---

## 子命令

### skill-kit init

```
skill-kit init <name>
```

在当前目录下创建名为 `<name>` 的 skill 项目骨架。

**参数：**

| 参数 | 说明 |
|------|------|
| `<name>` | Skill 名称，必须为 kebab-case（如 `my-skill`） |

**生成的结构：**

```
<name>/
├── SKILL.md
├── _meta.json
├── README.md
├── scripts/
│   └── run.sh
└── references/
```

**示例：**

```bash
skill-kit init doubao-video
cd doubao-video
```

---

### skill-kit dev

```
skill-kit dev [options]
```

以 watch 模式启动本地开发，监听文件变化并自动重新执行 lint。

**选项：**

| 选项 | 说明 |
|------|------|
| `--no-lint` | 禁用自动 lint，只监听变化 |
| `--watch <glob>` | 自定义监听的文件模式（默认：`**/*.{md,json,sh}`） |

**示例：**

```bash
skill-kit dev
# 修改 SKILL.md 或 scripts/*.sh 后自动检查
```

---

### skill-kit test

```
skill-kit test [options]
```

运行 skill 测试套件（从 `skill-tests.json` 加载），或以 ad-hoc 模式测试单个脚本。

**选项：**

| 选项 | 说明 |
|------|------|
| `--dry-run` | 注入 `DRY_RUN=1` 到脚本环境，跳过实际 API 调用 |
| `--script <path>` | 指定要测试的脚本（默认：`scripts/run.sh`） |
| `--args <args>` | 传给脚本的参数，空格分隔（用引号包裹） |
| `--expect <keys>` | 期望出现的协议行键名，逗号分隔（如 `TASK_SUBMITTED,VIDEO_URL`） |
| `--timeout <ms>` | 最大执行时间，毫秒（默认：30000） |

**示例：**

```bash
# 运行 skill-tests.json 中的所有测试
skill-kit test

# Ad-hoc 测试，dry-run 模式
skill-kit test --dry-run --expect TASK_SUBMITTED

# 指定脚本和参数
skill-kit test --script scripts/run.sh --args "my prompt" --expect VIDEO_URL

# 自定义超时
skill-kit test --timeout 60000
```

---

### skill-kit lint

```
skill-kit lint
```

检查 skill 规范合规性，输出错误（error）和警告（warning）。

**检查项：**

- 必要文件是否存在（`SKILL.md`、`_meta.json`、`README.md`、`scripts/`）
- `SKILL.md` frontmatter 必填字段（`name`、`description`）和格式（kebab-case）
- `_meta.json` 格式和 semver 版本号
- `SKILL.md` 与 `_meta.json` 的 `requires.env` 一致性
- 脚本文件是否有执行权限和 shebang 行

**退出码：**

| 退出码 | 含义 |
|--------|------|
| `0` | Lint 通过（可能有警告） |
| `1` | 存在 error |

**示例：**

```bash
skill-kit lint
# 输出示例：
#   ✓ SKILL.md
#   ✗ ERROR: _meta.json slug is not valid kebab-case
#   ⚠ WARN:  description is 130 chars, recommend ≤ 120
# 1 error(s), 1 warning(s)
```

---

### skill-kit publish

```
skill-kit publish [options]
```

打包 skill 并发布到 ClawHub。发布前自动运行 lint，存在 error 时中止。

**选项：**

| 选项 | 说明 |
|------|------|
| `--dry-run` | 执行打包和验证，但不实际推送到 ClawHub |
| `--skip-checklist` | 跳过交互式发布前 checklist 确认 |
| `--token <token>` | ClawHub API token（也可通过 `CLAWHUB_TOKEN` 环境变量设置） |

**发布流程：**

1. 自动运行 `skill-kit lint`（存在 error 则中止）
2. 显示发布前 checklist，等待确认
3. 打包 skill 目录（排除 `node_modules`、`.git` 等）
4. 推送至 ClawHub API

**示例：**

```bash
# 正式发布
export CLAWHUB_TOKEN="your-clawhub-token"
skill-kit publish

# 预演模式（不推送）
skill-kit publish --dry-run
```

---

### skill-kit workflow

```
skill-kit workflow <lint|dry-run|step> [file.prose]
```

工作流调试和测试工具，用于验证和调试 OpenProse `.prose` 文件。

**子命令：**

| 子命令 | 说明 |
|--------|------|
| `lint <file.prose>` | 检查语法、skill 引用、数据流 |
| `dry-run <file.prose>` | 静态展示执行路径 |
| `step <file.prose>` | 交互式单步执行 |

#### workflow lint

```
skill-kit workflow lint workflows/main.prose
```

检查内容：
- **语法** — `.prose` 文件是否可正确解析
- **结构** — `if/then/else`、`for_each/do` 是否配对
- **Skill 引用** — 被调用的 skill 是否存在于 `skills/` 目录
- **数据流** — 变量 `{var}` 是否在使用前定义

```
输出示例：
  ✓ parse OK
  ✓ structure valid
  ✓ skill 'search-leads' found
  ✓ undefined variable {merge.aLeads} at line 45
```

#### workflow dry-run

```
skill-kit workflow dry-run workflows/main.prose
```

静态分析 workflow，展示每一步会做什么，但不实际执行。

```
输出示例：
  [1] input: product=玻璃非球面透镜, industries=[安防,车载...]
  [2] parallel:
        ├─ [2a] session: search-leads (安防)
        ├─ [2b] session: search-leads (车载)
        └─ [2c] session: search-leads (工业)
  [3] if: "{classify.aCount}" > 0
      → then branch
        [3a] session: wecom-add-contacts (for each of 5 A-leads)
  [4] session: wecom-send-report
```

#### workflow step

```
skill-kit workflow step workflows/main.prose
```

交互式单步执行，每步暂停等待确认。

**控制：**

| 按键 | 说明 |
|------|------|
| `Enter` | 执行当前步骤 |
| `n` | 跳过当前步骤 |
| `v` | 查看详细输入 |
| `s` | 跳过后续步骤 |
| `q` | 退出 |

---

## 环境变量

| 变量 | 命令 | 说明 |
|------|------|------|
| `CLAWHUB_TOKEN` | `publish` | ClawHub API 认证 token |
| `SKILL_KIT_DEBUG` | 全部 | 设为 `1` 开启详细调试输出 |

---

## 参见

- [Getting Started](./getting-started.md)
- [脚本输出协议](./scripting-protocol.md)
- [本地测试](./testing.md)
- [发布流程](./publishing.md)
