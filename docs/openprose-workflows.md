# OpenProse Workflow Orchestration

Use OpenProse to orchestrate multiple skills into complex, multi-step business workflows.

---

## How OpenProse and Skills Relate

```
OpenProse Workflow (.prose)
├── Defines flow logic (parallel, condition, loop)
├── Calls skills via session: skill-name
└── Passes context between skills

Skill (built with skill-kit)
├── Does one focused task (search, classify, send message)
├── Loaded by OpenClaw at startup
└── Executed when called by OpenProse or agent
```

A skill built with skill-kit is **naturally OpenProse-compatible** — no extra work needed.

---

## Quick Example: Two-Skill Workflow

Given these skills installed in your OpenClaw:

- `search-leads` — searches for potential customers
- `classify-leads` — scores leads as A/B/C

A simple workflow:

```prose
input: 搜索玻璃非球面透镜目标客户

session search:
  skill: search-leads
  prompt: "搜索国内玻璃非球面透镜、光学镜片、镜头零部件的生产型企业"

session classify:
  skill: classify-leads
  prompt: "对以下线索进行A/B/C分级: {search.results}"

agent report:
  model: sonnet
  prompt: "汇总 {classify.results}，生成今日获客报表"
```

---

## Calling Skills

### Basic: `session: skill-name`

```prose
session search:
  skill: search-leads
  prompt: "搜索安防镜头厂"
```

The `skill:` field names the skill to call. The `prompt:` is the user message sent to that skill.

### With input variables

```prose
input:
  keywords: ["玻璃非球面透镜", "光学镜片"]
  channels: ["baidu", "qichacha"]

session search:
  skill: search-leads
  prompt: "在 {channels} 上搜索 {keywords}"
```

### Capturing results

```prose
session search:
  skill: search-leads
  prompt: "搜索玻璃非球面透镜客户"

# Store result in variable
lead-list = search.results
```

---

## Parallel Execution

Run multiple skills simultaneously:

```prose
input: 非球面透镜获客任务

parallel:
 安防搜索 = session: search-leads
    prompt: "搜索安防镜头厂"
  车载搜索 = session: search-leads
    prompt: "搜索车载镜头厂"
  工业搜索 = session: search-leads
    prompt: "搜索工业视觉镜头厂"

# Merge results
agent merge:
  model: sonnet
  prompt: "合并以下搜索结果并去重: 安防{安防搜索.results}, 车载{车载搜索.results}, 工业{工业搜索.results}"
```

---

## Conditional Logic

```prose
session search:
  skill: search-leads
  prompt: "搜索目标客户"

agent qualify:
  model: sonnet
  prompt: "判断 {search.results} 中哪些是高意向客户（A级）"

# Only proceed if we have A-level leads
if: "{qualify.hasA}" == "true"
then:
  session add-wechat:
    skill: wecom-add-contacts
    prompt: "添加以下高意向客户: {qualify.aLeads}"
  session follow-up-a:
    skill: follow-up-sop
    prompt: "执行A级客户跟进SOP"
else:
  session nurture:
    skill: send-nurture-content
    prompt: "发送培育内容给现有线索"
```

---

## Multi-Step Pipeline with State

```prose
input: 玻璃非球面透镜获客

# Step 1: Search
session search:
  skill: search-leads
  prompt: "搜索玻璃非球面透镜目标客户"
  save: search-results.json

# Step 2: Filter and classify
session filter:
  skill: classify-leads
  prompt: "过滤贸易商，保留生产型企业，按A/B/C分级"
  input: { search: search }
  save: classified-leads.json

# Step 3: Add WeChat (throttled)
session add-wechat:
  skill: wecom-add-contacts
  prompt: "给A级、B级客户发送加微信请求"
  input: { leads: filter.abLeads }
  save: wechat-results.json

# Step 4: Follow-up schedule
session schedule-followup:
  skill: follow-up-scheduler
  prompt: "为每个添加成功的客户安排跟进任务"
  input:
    leads: filter.abLeads
    added: add-wechat.successful

# Step 5: Daily report
session report:
  skill: wecom-send-report
  prompt: "生成今日获客报表"
  input:
    found: filter.total
    classified: filter.classification
    added: add-wechat.count
    successful: add-wechat.successful
```

---

## Scheduled Workflows

OpenProse workflows can be triggered by cron schedule via OpenClaw config:

```json
{
  "skills": {
    "entries": {
      "daily-lead-gen": {
        "enabled": true,
        "config": {
          "workflow": "./workflows/daily-lead-gen.prose",
          "schedule": "0 9,15,21 * * *"
        }
      }
    }
  }
}
```

Or trigger manually:

```bash
/prose run daily-lead-gen.prose
/prose run ./workflows/lead-gen.prose
```

---

## Best Practices

### Design skills to be composable

Each skill should do **one focused thing**:
- `search-leads` — only searches
- `classify-leads` — only classifies
- `add-wechat` — only adds contacts
- `send-report` — only sends reports

This makes skills reusable across different workflows.

### Use input/output contracts

Document what each skill expects and returns:

```yaml
# In SKILL.md frontmatter
metadata: {"input": {"keywords": "array", "channels": "array"}, "output": {"leads": "array"}}
```

### Handle errors gracefully

```prose
session risky-step:
  skill: external-api-call
  prompt: "调用外部API"
  timeout: 30s
  on_error:
    retry: 3
    fallback: session manual-review
```

### Review .prose files before running

As noted in the OpenProse docs: treat `.prose` files like code. A workflow with external API calls or WeChat operations can have real-world consequences.

---

## Example: Complete Lead Generation Workflow

This combines everything above into a production-ready workflow:

```prose
input:
  product: 玻璃非球面透镜
  target_industries: [安防, 车载, 工业视觉, 激光雷达]
  schedule: "0 9,15,21 * * *"

# ── Parallel: Search across channels ──────────────────────────
parallel:
  安防线索 = session: search-leads
    prompt: "搜索 {product} 的安防镜头厂、车载镜头厂目标客户"
    params:
      industry: 安防
      channels: [baidu, qichacha, tianyancha]

  车载线索 = session: search-leads
    prompt: "搜索 {product} 的车载镜头厂目标客户"
    params:
      industry: 车载
      channels: [baidu, qichacha]

  工业线索 = session: search-leads
    prompt: "搜索 {product} 的工业视觉企业"
    params:
      industry: 工业
      channels: [baidu, 1688]

# ── Merge and classify ────────────────────────────────────────
agent merge:
  model: sonnet
  prompt: "合并 {安防线索.results}, {车载线索.results}, {工业线索.results}，去重后按A/B/C分级"

# ── Add high-intent leads to WeChat ───────────────────────────
if: "{merge.aCount}" > 0
then:
  session add-a:
    skill: wecom-add-contacts
    prompt: "添加A级客户到企业微信，验证语: 您好我是XX光学玻璃非球面透镜厂家"
    for_each: merge.aLeads
    throttle: 30/day

  session send-welcome:
    skill: wecom-send-message
    prompt: "发送欢迎话术给通过的好友"
    for_each: add-a.successful

if: "{merge.bCount}" > 0
then:
  session add-b:
    skill: wecom-add-contacts
    prompt: "添加B级客户到企业微信"
    for_each: merge.bLeads
    throttle: 20/day

# ── Schedule follow-up tasks ─────────────────────────────────
session schedule-followup:
  skill: follow-up-scheduler
  prompt: "为添加成功的客户安排跟进: A类1h内发资料，B类第1天发产品册"
  input:
    a_leads: merge.aLeads
    b_leads: merge.bLeads

# ── Daily report at 21:00 ──────────────────────────────────────
if: "{schedule}" == "21:00"
then:
  session report:
    skill: wecom-send-report
    prompt: "生成今日获客报表：线索总数、A/B/C分类、添加数、通过数、待跟进"
```

---

## Packaging a Workflow as a Skill

If a workflow is frequently used, package it as a skill so it can be triggered via `/workflow-name` after publishing to ClawHub.

**Create a workflow skill:**

```bash
skill-kit init workflow my-workflow
cd my-workflow
# Edit workflows/main.prose
```

**Project structure:**

```
my-workflow/
├── SKILL.md           # Embeds the .prose, callable via /my-workflow
├── _meta.json
├── workflows/
│   └── main.prose     # Edit this to define your workflow
└── steps/             # Optional: reusable step scripts
```

**SKILL.md structure:**

```yaml
---
name: my-workflow
description: My workflow description
user-invocable: true
metadata: {"openclaw":{"command-dispatch":"tool","command-tool":"prose_run"}}
---

## Trigger

When user says "/my-workflow" or asks to...

## Workflow

The embedded workflow:

\`\`\`prose
\$(cat workflows/main.prose)
\`\`\`
```

**See also:** [Workflow Skill Example](./examples/workflow-skill.SKILL.md)

---

## See Also

- [llm.md — OpenProse section](../llm.md#openprose-prose) — Full OpenProse syntax reference
- [OpenProse documentation](https://docs.openclaw.ai/prose) — Official OpenProse spec
- [Skill Anatomy](./skill-anatomy.md) — How to build skills that work well with OpenProse
- [Testing](./testing.md) — Testing skills in isolation before wiring into workflows
