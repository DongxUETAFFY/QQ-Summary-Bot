# QQ-Summary-Bot

一个基于 TypeScript 的双运行时 QQ 群知识沉淀与 AI 日报系统。自动监听 QQ 群消息，每天生成两篇 AI 驱动的学习总结报告（文本摘要 + PDF），同时支持群内 `/testseed` 指令和 `@机器人` 的实时 AI 对话。

## 核心功能

- **实时群聊 AI 回复**：通过 `/testseed` 指令或 `@机器人` 触发 AI 对话，支持上下文连续对话（最近 5 轮）、网络搜索增强、安全关键词过滤，以及两种人格模式（默认 `testseed` 和趣味 `testseedtaffy` 塔菲风格）。
- **每日双次学习摘要**：每天 15:00 和 23:59（北京时间）自动生成两篇 AI 总结报告，覆盖核心主题、关键要点、深度分析、未决问题、补充回答、提案建议、术语解释等结构化内容。
- **PDF 报告生成**：通过 Cloudflare Browser Binding（Puppeteer）将结构化摘要渲染为专业排版的 A4 中文 PDF 报告。
- **重点成员洞察**：可配置高信号成员名单，对其发言进行知识信号提取、泛化重组和延伸提问标注。
- **前沿术语解释**：AI 自动识别并解释 SDD、TDD、DDD、MCP、RAG、evals、context engineering、agent workflows 等前沿术语，配有定义、上下文含义、重要性和对比辨析。
- **网络信息增强**：通过 Tavily Search API 进行智能搜索规划，为摘要补充相关资源、最新背景和扩展阅读（优先权威文档和论文来源）。
- **私聊投递管道**：先发送文本摘要，再通过 NapCatQQ 上传 PDF 文件，支持幂等投递和重试机制。

## 架构概览

```
┌─────────────────────────────────────────────────┐
│                    QQ 群聊                       │
└─────────────────┬───────────────────────────────┘
                  │
        ┌─────────▼──────────┐
        │   NapCatQQ 容器     │  ← QQ Bot 框架 (Docker)
        └─────────┬──────────┘
                  │ webhook
        ┌─────────▼──────────┐
        │  sync-agent 容器    │  ← Node.js 同步代理 (Docker)
        │  • 消息转发         │
        │  • 长摘要生成       │
        │  • 投递任务轮询     │
        └─────────┬──────────┘
                  │ HTTPS
        ┌─────────▼──────────┐
        │ Cloudflare Worker  │  ← 核心 API + 调度
        │  • D1 数据库        │
        │  • 聊天 API         │
        │  • PDF 渲染         │
        │  • 定时触发器       │
        └────────────────────┘
```

### `worker/` — Cloudflare Worker

- 消息入库 API
- 群聊指令 API
- D1 数据持久化
- 摘要任务创建与完成
- 投递任务管理
- HTML 报告 / PDF 渲染
- Cron 定时触发器

### `server/` — Node.js 同步代理

- 接收 NapCatQQ webhook 事件
- 转发原始消息到 Worker
- 轮询待处理的投递任务
- 发送 QQ 私聊文本和 PDF
- 在服务端执行长摘要生成（避免 Worker 超时）

### `deploy/` — 部署资源

- Docker Compose 编排（NapCat + sync-agent）
- Server Dockerfile
- 环境变量模板

## 技术栈

| 层级 | 技术 |
|------|------|
| 语言 | TypeScript（严格模式，ES 模块） |
| Worker 运行时 | Cloudflare Workers (Wrangler CLI) |
| Worker 数据库 | Cloudflare D1 (SQLite 兼容) |
| Worker 浏览器 | Cloudflare Browser Binding (Puppeteer) |
| Server 运行时 | Node.js 22 |
| QQ 接入 | NapCatQQ (Docker) |
| AI / LLM | DeepSeek API（兼容 OpenAI 接口） |
| 网络搜索 | Tavily Search API |
| 部署 | Docker Compose |
| 测试 | Vitest |

## 每日摘要时间表

| 报告 | Cron (UTC) | 北京时间 | 覆盖范围 |
|------|-----------|---------|---------|
| 午后报告 | `0 7 * * *` (07:00) | 15:00 | 当日 00:00–14:59 的消息 |
| 晚间报告 | `59 15 * * *` (15:59) | 23:59 | 当日 15:00–23:58 的消息 |

每篇报告产出：

1. 一份短文本摘要（学习概览、核心要点、开放问题、补充回答、提案建议、重点成员洞察）
2. 一份完整 PDF 报告（包含所有板块 + 术语解释 + 网络增强资源）

## 快速开始

### 前置条件

- Node.js 22+
- Docker 和 Docker Compose
- Cloudflare 账号（已开通 Workers、D1、Browser Binding）
- NapCatQQ 部署环境
- DeepSeek API Key
- Tavily API Key（可选，用于网络增强）

### 1. 部署 Worker

```bash
cd worker
npm install

# 设置 Worker 密钥
npx wrangler secret put AGENT_TOKEN
npx wrangler secret put VOLCENGINE_API_KEY
npx wrangler secret put VOLCENGINE_MODEL
npx wrangler secret put VOLCENGINE_CHAT_MODEL
npx wrangler secret put REPORT_RECIPIENT_QQ
npx wrangler secret put MONITORED_GROUP_ID
npx wrangler secret put MONITORED_GROUP_NAME
npx wrangler secret put TAVILY_API_KEY   # 可选

# 创建 D1 数据库并应用迁移
npx wrangler d1 create qq-summary-db
npx wrangler d1 execute qq-summary-db --file=./schema/001_initial.sql
npx wrangler d1 execute qq-summary-db --file=./schema/002_chat_turns.sql
npx wrangler d1 execute qq-summary-db --file=./schema/003_delivery_task_idempotency.sql

# 类型检查、测试、部署
npm run typecheck
npm test
npm run deploy
```

### 2. 部署 Server

```bash
cd server
npm install
npm test
npm run typecheck
npm run build

# 复制环境变量模板并填写实际值
cp ../deploy/server.env.example ../deploy/server.env
# 编辑 ../deploy/server.env 填入真实配置

npm start
```

### 3. 使用 Docker Compose 一键部署

```bash
cd deploy
# 确保 server.env 已正确配置
docker compose up -d
```

## 配置说明

### Server 环境变量 (`deploy/server.env`)

| 变量 | 说明 |
|------|------|
| `PORT` | sync-agent 监听端口 |
| `WORKER_BASE_URL` | Cloudflare Worker 基础 URL |
| `AGENT_TOKEN` | 内部 API 认证令牌 |
| `MONITORED_GROUP_ID` | 被监听的 QQ 群号 |
| `RECIPIENT_QQ` | 接收报告的目标 QQ 号 |
| `BOT_QQ` | 机器人 QQ 号 |
| `NAPCAT_BASE_URL` | NapCatQQ API 地址 |
| `NAPCAT_ACCESS_TOKEN` | NapCatQQ 访问令牌 |
| `POLL_INTERVAL_MS` | 投递轮询间隔（毫秒） |
| `SUMMARY_CHECK_INTERVAL_MS` | 摘要任务轮询间隔（毫秒） |
| `DOWNLOAD_DIR` | PDF 下载目录 |
| `PRIORITY_MEMBER_IDS` | 重点成员 QQ 号列表 |
| `VOLCENGINE_API_KEY` | LLM API 密钥 |
| `VOLCENGINE_MODEL` | LLM 模型名称 |
| `VOLCENGINE_BASE_URL` | LLM API 基础 URL |
| `FISH_AUDIO_API_KEY` | TTS 语音合成密钥（可选） |
| `FISH_AUDIO_REFERENCE_ID` | TTS 参考音色 ID（可选） |
| `FISH_AUDIO_BASE_URL` | TTS API 基础 URL（可选） |

### Worker 密钥 (Wrangler Secrets)

| 密钥 | 说明 |
|------|------|
| `AGENT_TOKEN` | 内部 API 认证令牌 |
| `VOLCENGINE_API_KEY` | LLM API 密钥 |
| `VOLCENGINE_MODEL` | 摘要用 LLM 模型 |
| `VOLCENGINE_CHAT_MODEL` | 聊天用 LLM 模型（可选） |
| `REPORT_RECIPIENT_QQ` | 接收报告的目标 QQ 号 |
| `MONITORED_GROUP_ID` | 被监听的 QQ 群号 |
| `MONITORED_GROUP_NAME` | 被监听的 QQ 群名称 |
| `TAVILY_API_KEY` | Tavily 搜索 API 密钥（可选） |

## 运行时流程

### 实时群聊回复

1. 用户在 QQ 群中发送 `/testseed ...` 或 `@机器人 ...`
2. NapCat 将事件推送到 sync-agent
3. sync-agent 调用 Worker 聊天 API
4. Worker 选择回复策略：
   - **快速路径**：对常见工具类问题、敏感内容拒绝、模型名称查询等进行无状态快速回复
   - **上下文路径**：使用最近 5 轮聊天记录进行 LLM 上下文生成
5. sync-agent 通过 NapCat 将回复发回群聊

### 每日摘要

1. Cloudflare Cron 触发器在北京时间 15:00 和 23:59 创建摘要任务
2. sync-agent 轮询发现待处理任务
3. sync-agent 拉取对应时间窗口的消息并通过 LLM 生成结构化摘要
4. Worker 存储摘要结果并创建投递任务
5. sync-agent 轮询投递任务，依次发送：
   - 私聊文本摘要
   - PDF 报告文件

## 本地开发

### Worker

```bash
cd worker
npm install
npm run dev        # 启动本地 Wrangler 开发服务器
npm test           # 运行测试
npm run typecheck  # 类型检查
```

### Server

```bash
cd server
npm install
npm test           # 运行测试
npm run typecheck  # 类型检查
npm run build      # 编译 TypeScript
npm start          # 启动服务
```

## 测试

本项目使用 Vitest 进行测试。

- Worker 测试：`worker/test/`（14 个测试文件）
- Server 测试：`server/test/`（8 个测试文件）

提交代码前请运行：

```bash
cd worker && npm test && npm run typecheck
cd server && npm test && npm run typecheck && npm run build
```

## 数据库结构

D1 数据库包含以下表：

- `monitored_groups` — 被监听的群组配置
- `raw_messages` — 原始消息存储
- `summary_jobs` — 摘要任务管理
- `delivery_tasks` — 投递任务队列
- `chat_turns` — 聊天上下文历史
- `system_config` — 系统配置键值存储

## 安全提醒

- **切勿提交真实密钥**：将 `deploy/server.env` 等敏感文件加入 `.gitignore`
- Worker 密钥通过 `wrangler secret put` 管理，不写入本地文件
- 所有 API 路由均需 `AGENT_TOKEN` 认证
- 包含敏感关键词检测，拒绝泄露 token/密钥/密码
- 避免随意重启 NapCat 容器，可能导致 QQ 登录态丢失

## 服务器部署

服务端建议部署在独立目录，如：

```bash
/opt/qq-syncer  # 项目目录，git clone 到的路径
```

典型部署流程：

1. 将 `server/` 和 `deploy/` 打包上传到 Ubuntu 服务器
2. 解压到部署目录
3. 仅重建 `sync-agent` 容器
4. 非必要不要重启 NapCat 容器（避免登录态丢失）

## 项目结构

```
├── worker/                     # Cloudflare Worker
│   ├── src/
│   │   ├── index.ts            # Worker 入口
│   │   ├── routes/             # API 路由
│   │   └── lib/                # 认证、数据库、聊天、摘要、PDF 等
│   ├── schema/                 # D1 数据库迁移文件
│   └── test/                   # Worker 测试
├── server/                     # Node.js 同步代理
│   ├── src/                    # 源码
│   ├── scripts/                # 脚本工具
│   └── test/                   # Server 测试
├── deploy/                     # 部署资源
│   ├── docker-compose.yml      # Docker 编排文件
│   ├── server.Dockerfile       # Server Docker 镜像
│   ├── server.env.example      # 环境变量模板
│   └── worker.env.example      # Worker 密钥模板
└── docs/                       # 项目文档
    └── superpowers/
        ├── plans/              # 实现计划
        └── specs/              # 设计文档
```

## 许可证

MIT
