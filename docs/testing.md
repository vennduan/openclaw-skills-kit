# 本地测试

`skill-kit test` 通过模拟 agent 调用脚本来验证 skill 行为，无需真实 agent 环境。

---

## 快速开始

在 skill 目录中运行：

```bash
skill-kit test
```

如果目录中有 `skill-tests.json`，自动加载并运行所有测试用例；否则以 ad-hoc 模式运行主脚本。

---

## skill-tests.json 结构

在 skill 根目录创建 `skill-tests.json` 来定义测试用例：

```json
{
  "tests": [
    {
      "name": "基本生成测试",
      "script": "scripts/run.sh",
      "args": ["A beautiful sunset over mountains"],
      "env": {
        "MY_API_KEY": "test-key-12345"
      },
      "expect": ["TASK_SUBMITTED", "VIDEO_URL"],
      "exitCode": 0
    },
    {
      "name": "缺少必填参数",
      "script": "scripts/run.sh",
      "args": [],
      "exitCode": 1
    },
    {
      "name": "dry-run 参数拼装验证",
      "script": "scripts/run.sh",
      "args": ["test prompt", "5"],
      "dryRun": true,
      "expect": ["TASK_SUBMITTED"],
      "notExpect": ["VIDEO_URL"]
    }
  ]
}
```

### 字段说明

| 字段 | 类型 | 必填 | 说明 |
|------|------|:----:|------|
| `name` | string | ✅ | 测试用例名称，显示在输出中 |
| `script` | string | — | 要测试的脚本路径（默认：`scripts/run.sh`） |
| `args` | string[] | — | 传给脚本的参数列表 |
| `env` | object | — | 注入的环境变量（键值对） |
| `dryRun` | boolean | — | 设为 `true` 时注入 `DRY_RUN=1`，脚本应跳过实际 API 调用 |
| `expect` | string[] | — | stdout 中必须出现的协议行键名 |
| `notExpect` | string[] | — | stdout 中不应出现的协议行键名 |
| `exitCode` | number | — | 期望的退出码（默认：0） |
| `timeout` | number | — | 最大执行时间（毫秒，默认：30000） |

---

## Dry-run 模式

Dry-run 模式用于在不调用外部 API 的情况下验证参数拼装逻辑。

```bash
skill-kit test --dry-run
```

当 `DRY_RUN=1` 被注入时，脚本应检测此变量并跳过实际网络请求：

```bash
#!/usr/bin/env bash
set -euo pipefail

API_KEY="${MY_API_KEY:?Error: MY_API_KEY is not set}"
PROMPT="${1:?Error: prompt is required}"

# Dry-run 模式：验证参数后直接退出
if [[ "${DRY_RUN:-0}" == "1" ]]; then
  echo "TASK_SUBMITTED: task_id=dry-run-task mode=async"
  echo "DRY_RUN: args validated OK"
  exit 0
fi

# 正常流程：调用外部 API
# ...
```

---

## CLI 参数（ad-hoc 测试）

当不使用 `skill-tests.json` 时，可通过命令行参数运行单次测试：

```bash
# 测试主脚本，期望 TASK_SUBMITTED 和 VIDEO_URL 出现
skill-kit test --script scripts/run.sh \
               --args "my prompt" \
               --expect TASK_SUBMITTED,VIDEO_URL

# dry-run 模式
skill-kit test --dry-run --expect TASK_SUBMITTED

# 自定义超时（10 秒）
skill-kit test --timeout 10000
```

---

## 输出示例

```
Loaded 3 test case(s) from skill-tests.json

  ✓ 基本生成测试
  ✗ 缺少必填参数
    - Expected exit code 1, got 0
  ✓ dry-run 参数拼装验证

2 passed, 1 failed
```

---

## 协议一致性检查

除了用户定义的断言，`skill-kit test` 还会自动检查：

- **协议行不得出现在 stderr**：`TASK_SUBMITTED`、`VIDEO_URL` 等若出现在 stderr 中，视为规范违反
- **退出码符合预期**：脚本失败应以非 0 退出

---

## 参见

- [脚本输出协议](./scripting-protocol.md)
- [CLI 参考](./cli.md)
- [示例：最简 Skill](./examples/minimal-skill.md)
