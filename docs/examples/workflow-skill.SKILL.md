---
name: lead-gen-workflow
description: 玻璃非球面透镜获客工作流：搜索→分类→加微信→跟进→报表
user-invocable: true
metadata: {"openclaw":{"command-dispatch":"tool","command-tool":"prose_run"}}
---

## Trigger

When the user says "/lead-gen-workflow" or asks to run the 玻璃非球面透镜获客 workflow.

## Execution

This workflow orchestrates multiple skills to complete a full lead generation cycle.

## Workflow

The embedded OpenProse workflow:

```prose
input:
  product: 玻璃非球面透镜
  industries: [安防, 车载, 工业视觉, 激光雷达]

# ── 1. 并行搜索多个渠道 ─────────────────────────────────────
parallel:
  安防 = session: search-leads
    prompt: "搜索{industries[0]}镜头厂、产品含玻璃非球面透镜的生产型企业"
  车载 = session: search-leads
    prompt: "搜索{industries[1]}镜头厂"
  工业 = session: search-leads
    prompt: "搜索{industries[2]}镜头厂"
  激光雷达 = session: search-leads
    prompt: "搜索{industries[3]}企业"

# ── 2. 合并去重 ─────────────────────────────────────────────
agent merge:
  model: sonnet
  prompt: "合并搜索结果，去重，输出线索列表"

# ── 3. 分类分级 ────────────────────────────────────────────
session classify:
  skill: classify-leads
  prompt: "对线索进行A/B/C分级"

# ── 4. 添加微信（按优先级） ────────────────────────────────
if: "{classify.aCount}" > 0
then:
  session add-a:
    skill: wecom-add-contacts
    prompt: "给A级客户发加微信请求"
    for_each: classify.aLeads
    throttle: 30/day

session welcome-a:
  skill: wecom-send-message
  prompt: "发送欢迎话术"
  for_each: add-a.successful

if: "{classify.bCount}" > 0
then:
  session add-b:
    skill: wecom-add-contacts
    prompt: "给B级客户发加微信请求"
    for_each: classify.bLeads
    throttle: 20/day

# ── 5. 安排跟进SOP ─────────────────────────────────────────
session schedule-followup:
  skill: follow-up-scheduler
  prompt: "为添加成功的客户安排跟进任务"

# ── 6. 报表 ────────────────────────────────────────────────
session report:
  skill: wecom-send-report
  prompt: "生成今日获客报表"
```

## Sub-Skills Used

- `search-leads` — Searches for potential customers across multiple channels
- `classify-leads` — Scores and classifies leads as A/B/C
- `wecom-add-contacts` — Adds contacts to WeCom (Enterprise WeChat)
- `wecom-send-message` — Sends messages via WeCom
- `follow-up-scheduler` — Schedules follow-up tasks based on lead class
- `wecom-send-report` — Sends daily reports via WeCom

## Prerequisites

- OpenProse plugin enabled
- All sub-skills installed via ClawHub
- WeCom bot configured with appropriate permissions
- WeChat Work (企业微信) account with API access

## Notes

- Treat .prose files like code — review before running
- This workflow executes real actions (searches, adds contacts, sends messages)
- Configure throttle limits to avoid WeChat API rate limits
