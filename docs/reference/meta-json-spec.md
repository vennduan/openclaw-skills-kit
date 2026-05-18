# _meta.json 字段规范

`_meta.json` 是 OpenClaw skill 的机器可读元数据文件，供 `skill-kit` CLI 工具（lint、publish）和 ClawHub 平台使用。

---

## 完整字段

| 字段 | 类型 | 必填 | 说明 |
|------|------|:----:|------|
| `slug` | string | ✅ | skill 的唯一标识符，对应 ClawHub 上的访问路径。格式：kebab-case，全小写，仅含字母、数字、连字符。示例：`doubao-video` |
| `version` | string | ✅ | 语义化版本号（[semver](https://semver.org/)）。格式：`MAJOR.MINOR.PATCH`。示例：`1.0.0` |
| `requires` | object | — | 运行时依赖声明，详见下方说明。应与 `SKILL.md` 中 `metadata.requires` 保持一致。 |
| `author` | string | — | 作者名或组织名。发布至 ClawHub 时展示。 |
| `license` | string | — | 开源许可证标识符（如 `MIT`、`Apache-2.0`）。 |
| `minCliVersion` | string | — | 运行此 skill 所需的最低 `skill-kit` CLI 版本（semver）。 |

---

## requires 结构

```json
{
  "requires": {
    "bins": ["curl", "jq"],
    "env": ["MY_API_KEY"]
  }
}
```

| 子字段 | 类型 | 说明 |
|--------|------|------|
| `bins` | string[] | 脚本依赖的系统可执行文件列表。`skill-kit lint` 会校验这些命令是否在 PATH 中。 |
| `env` | string[] | 必须在环境中设置的变量名列表。`skill-kit lint` 会检查是否已配置（不检查值）。 |

---

## 完整示例文件

```json
{
  "slug": "doubao-video",
  "version": "1.2.0",
  "author": "example-org",
  "license": "MIT",
  "minCliVersion": "0.3.0",
  "requires": {
    "bins": ["curl", "jq"],
    "env": ["DOUBAO_API_KEY"]
  }
}
```

---

## 版本号管理规范

- 发布前必须更新 `version` 字段
- 遵循 semver 语义：
  - **MAJOR**：不向后兼容的接口变更
  - **MINOR**：向后兼容的新功能
  - **PATCH**：向后兼容的 bug 修复
- `skill-kit publish` 会拒绝发布与 ClawHub 上已有版本相同的版本号

---

## 与 SKILL.md 的一致性要求

`_meta.json` 中的 `requires` 必须与 `SKILL.md` frontmatter 中的 `metadata.requires` 保持同步。`skill-kit lint` 会对比两者并在不一致时报告警告。

---

## 参见

- [SKILL.md 字段规范](./skill-md-spec.md)
- [环境变量命名约定](./env-conventions.md)
