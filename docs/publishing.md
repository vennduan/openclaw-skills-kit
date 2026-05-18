# 发布流程

将 skill 发布到 ClawHub 的完整步骤。

---

## 发布前提

- 已安装 `skill-kit` CLI（`npm install -g openclaw-skill-kit`）
- 拥有 ClawHub 账号和 API token（登录后在 [ClawHub 设置页](https://clawhub.io/settings/tokens) 创建）

---

## 四步发布流程

### 步骤 1：运行 Lint 检查

```bash
skill-kit lint
```

Lint 会检查：
- `SKILL.md` frontmatter 必填字段（`name`、`description`）格式正确
- `_meta.json` 存在且 `slug`、`version` 格式正确（semver）
- `SKILL.md` 与 `_meta.json` 的 `requires.env` 一致
- 脚本文件有执行权限

修复所有 error 后再继续（warning 不阻断发布）。

---

### 步骤 2：更新版本号

编辑 `_meta.json` 中的 `version` 字段，遵循 [semver](https://semver.org/) 规范：

```json
{
  "version": "1.2.0"
}
```

| 变更类型 | 版本升级规则 | 示例 |
|---------|-------------|------|
| 不兼容的接口变更 | MAJOR（大版本） | `1.0.0` → `2.0.0` |
| 向后兼容的新功能 | MINOR（中版本） | `1.0.0` → `1.1.0` |
| Bug 修复 | PATCH（小版本） | `1.0.0` → `1.0.1` |

ClawHub 会拒绝发布与已有版本相同的版本号。

---

### 步骤 3：执行发布

配置 ClawHub token 并运行：

```bash
# 方式一：环境变量（推荐，避免 token 出现在命令历史）
export CLAWHUB_TOKEN="your-clawhub-token"
skill-kit publish

# 方式二：命令行参数
skill-kit publish --token "your-clawhub-token"
```

`skill-kit publish` 会自动：
1. 再次运行 lint（存在 error 则中止）
2. 显示发布前 checklist
3. 打包 skill 目录
4. 推送至 ClawHub API

---

### 步骤 4：确认发布前 Checklist

发布命令运行后，会展示交互式 checklist：

```
Pre-publish checklist:

  [✓] SKILL.md 包含完整的触发条件、执行步骤和交付标准
  [✓] 所有环境变量已在 _meta.json requires.env 中声明: [DOUBAO_API_KEY]
  [✓] scripts/ 中的脚本有执行权限 (chmod +x)
  [?] README.md 说明了如何获取 API key

Proceed with publish? [y/N]
```

确认所有项目后输入 `y` 完成发布。

---

## 发布前 Checklist 详细说明

| 检查项 | 如何满足 |
|--------|---------|
| SKILL.md 有完整的交付标准定义 | 正文包含触发条件、执行步骤和成功/失败定义 |
| 环境变量在 `requires.env` 中声明 | `_meta.json` 的 `requires.env` 列出所有必需的环境变量 |
| 脚本有执行权限 | `chmod +x scripts/*.sh`（`skill-kit init` 会自动设置） |
| README 说明如何获取 API key | README.md 包含服务注册链接和环境变量配置示例 |

---

## 高级选项

### 预演模式（不推送）

```bash
skill-kit publish --dry-run
```

执行打包和 lint，但不实际推送到 ClawHub。用于在 CI 中验证 skill 可发布状态。

### 跳过交互式 Checklist

```bash
skill-kit publish --skip-checklist
```

适用于 CI/CD 流水线自动发布场景。

---

## 发布后

发布成功后，skill 将在以下地址可访问：

```
https://clawhub.io/skills/<slug>
```

用户可通过以下方式安装：

```bash
# OpenClaw 用户安装 skill
openclaw install <slug>
```

---

## 常见问题

**发布失败：HTTP 409 Conflict**
版本号已存在，更新 `_meta.json` 中的 `version` 后重试。

**发布失败：HTTP 401 Unauthorized**
检查 `CLAWHUB_TOKEN` 是否正确，或在 ClawHub 设置页重新生成 token。

**lint 报 "not executable"**
运行 `chmod +x scripts/*.sh` 后重试。

---

## 参见

- [CLI 参考](./cli.md)
- [Skill Anatomy](./skill-anatomy.md)
- [本地测试](./testing.md)
