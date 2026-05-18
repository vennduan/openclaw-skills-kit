# OpenClaw Skill Kit — 开发框架规划文档

A developer framework for building, testing, and publishing OpenClaw skills.

官方文档参考：https://docs.openclaw.ai

---

## 项目定位

为 OpenClaw skill 开发者提供完整工具链：脚手架生成项目结构、开发规范统一接口约定、本地测试工具验证行为、一键发布到 ClawHub。

目标用户：希望开发并发布 OpenClaw skills 的开发者。

---

## 项目名

`openclaw-skill-kit`（待定）

---

## 文档结构

```
docs/
├── getting-started.md        # 5分钟上手
├── concepts.md               # 核心概念
├── cli.md                    # CLI 用法
├── skill-anatomy.md          # skill 文件解剖
├── scripting-protocol.md     # 脚本输出协议规范
├── testing.md                # 本地测试
├── publishing.md             # 发布流程
├── examples/
│   ├── minimal-skill.md      # 最简示例
│   ├── api-skill.md          # 调用外部 API
│   └── media-skill.md        # 处理文件/媒体
└── reference/
    ├── skill-md-spec.md      # SKILL.md 完整字段规范
    ├── meta-json-spec.md     # _meta.json 字段规范
    └── env-conventions.md    # 环境变量命名约定
```

---

## 各节内容规划

### getting-started.md

- 安装 skill-kit CLI
- `skill-kit init my-skill` 生成项目骨架
- 本地开发 → 测试 → 发布完整流程演示

### concepts.md

核心概念：

- **skill 的本质**：给 agent 读的行为指令（SKILL.md）+ 给 shell 执行的脚本（scripts/）
- **SKILL.md**：agent 的说明书，定义行为流程、参数收集规则、交付标准
- **脚本输出协议**：agent 与脚本之间的结构化接口（stdout 协议行）
- **环境变量约定**：API key、输出目录等的命名规范

### cli.md

```bash
skill-kit init <name>       # 生成项目结构
skill-kit dev               # 本地开发模式（watch）
skill-kit test              # 运行测试套件
skill-kit lint              # 检查 SKILL.md 和脚本规范
skill-kit publish           # 打包并发布到 ClawHub
skill-kit --version
skill-kit --help
```

### skill-anatomy.md

每个文件的作用和规范：

| 文件 | 作用 |
|------|------|
| `SKILL.md` | agent 行为定义（frontmatter + 指令正文） |
| `_meta.json` | skill 元数据（slug、version、requires） |
| `scripts/*.sh` | 实际执行脚本 |
| `references/*.md` | API 文档、参数参考 |
| `README.md` | 面向用户的安装说明 |

### scripting-protocol.md

脚本与 agent 之间的标准化 stdout 协议：

| 输出行格式 | 触发时机 | agent 行为 |
|-----------|---------|-----------|
| `TASK_SUBMITTED: task_id=<id> mode=<mode>` | 任务提交成功 | 确认任务已开始，告知用户 |
| `STATUS_UPDATE: <message>` | 每 N 秒进度更新 | 立即转发给用户，不缓存 |
| `VIDEO_URL=<url>` | 生成成功 | 提取并展示 |
| `LOCAL_FILE=<path>` | 文件下载完成 | 告知本地路径 |
| `POLL_TIMEOUT: task_id=<id>` | 轮询超时 | 引导用户去控制台查看 |
| `ERROR: <message>` (stderr) | 任何失败 | 展示错误，提供操作建议 |

**规范原则：**
- 每行一个事件，格式为 `KEY=value` 或 `KEY: message`
- 不在 stdout 混入调试信息（调试用 stderr）
- 必须实现超时退出，不能无限轮询

### testing.md

本地测试方案：

- `skill-kit test` 模拟 agent 调用脚本，捕获 stdout
- 断言协议行是否出现（`TASK_SUBMITTED`、`VIDEO_URL` 等）
- dry-run 模式：不实际调用外部 API，验证参数拼装逻辑
- 测试用例结构示例

### publishing.md

发布流程：

1. `skill-kit lint` — 验证 SKILL.md frontmatter、_meta.json、脚本权限
2. 更新 `_meta.json` 中的 `version`（semver）
3. `skill-kit publish` — 打包并推送 ClawHub
4. 发布前 checklist：
   - [ ] SKILL.md 有完整的交付标准定义
   - [ ] 环境变量在 `_meta.json` 的 `requires.env` 中声明
   - [ ] 脚本有执行权限（`chmod +x`）
   - [ ] README 说明如何获取 API key

### examples/minimal-skill.md

最简 skill 骨架，只包含：
- 最小化 SKILL.md（frontmatter + 单一动作）
- 一个输出协议完整的 shell 脚本
- 对应 _meta.json

### examples/api-skill.md

调用外部 REST API 的 skill 模式：
- API key 通过环境变量注入
- 异步任务轮询模式（submit → poll → deliver）
- 错误码统一处理

### examples/media-skill.md

处理文件/媒体的 skill 模式：
- 本地文件下载与保存
- 输出目录配置（环境变量覆盖）
- macOS/Linux 跨平台处理

### reference/skill-md-spec.md

SKILL.md frontmatter 完整字段：

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `name` | string | ✅ | skill 唯一标识符（kebab-case） |
| `description` | string | ✅ | 一句话描述，agent 加载时展示 |
| `homepage` | string | — | 项目主页或文档链接 |
| `metadata` | object | — | 扩展元数据（requires、primaryEnv 等） |

metadata.requires 结构：

```yaml
metadata: {"requires":{"bins":["jq","curl"],"env":["MY_API_KEY"]},"primaryEnv":"MY_API_KEY"}
```

### reference/meta-json-spec.md

`_meta.json` 完整字段：

| 字段 | 类型 | 说明 |
|------|------|------|
| `slug` | string | skill 的唯一 slug，对应 ClawHub 地址 |
| `version` | string | semver 版本号 |

### reference/env-conventions.md

环境变量命名约定：

| 用途 | 命名格式 | 示例 |
|------|---------|------|
| API Key | `<SERVICE>_API_KEY` | `DOUBAO_API_KEY` |
| 输出目录 | `<SERVICE>_OUTPUT_DIR` | `DOUBAO_OUTPUT_DIR` |
| 端点覆盖 | `<SERVICE>_API_BASE` | `DOUBAO_API_BASE` |

规则：全大写、下划线分隔、服务名前缀。

---

## 技术栈建议

| 组件 | 建议 |
|------|------|
| CLI 框架 | Node.js（与 OpenClaw 生态一致） |
| 脚本语言 | Bash（跨平台兼容性好） |
| 测试框架 | 待定（可自研轻量断言工具） |
| 发布 | ClawHub API |

---

## 开发优先级

1. **P0** — 脚手架（`skill-kit init`）+ SKILL.md / _meta.json 规范文档
2. **P1** — 本地测试工具（`skill-kit test`）
3. **P2** — lint 检查（`skill-kit lint`）
4. **P3** — 发布流程（`skill-kit publish`）
