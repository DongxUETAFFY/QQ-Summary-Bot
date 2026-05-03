import type {
  PriorityMemberInsight,
  ProposalSuggestion,
  SummaryResult,
  SummaryWebEnrichment,
  SupplementalAnswer,
  WebEnrichmentItem,
  WebEnrichmentSource
} from "../types";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderSourceList(sources: WebEnrichmentSource[]): string {
  if (sources.length === 0) {
    return '<p class="small">本条暂无可展示来源。</p>';
  }

  return `<ul>${sources
    .map(
      (source) =>
        `<li><a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.title)}</a></li>`
    )
    .join("")}</ul>`;
}

function renderEnrichmentCards(items: WebEnrichmentItem[]): string {
  if (items.length === 0) {
    return '<p class="small">本时段没有抽取到值得联网补充的条目。</p>';
  }

  return items
    .map(
      (item) => `
      <section class="card">
        <h3>${escapeHtml(item.topic)}</h3>
        <p>${escapeHtml(item.summary)}</p>
        ${renderSourceList(item.sources)}
      </section>`
    )
    .join("");
}

function renderExtendedReading(enrichment: SummaryWebEnrichment | undefined): string {
  const reading = enrichment?.extendedReading || [];
  if (reading.length === 0) {
    return '<p class="small">本时段没有整理出额外延伸阅读。</p>';
  }

  return `<section class="card"><ul>${reading
    .map(
      (item) =>
        `<li><a href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer">${escapeHtml(item.title)}</a></li>`
    )
    .join("")}</ul></section>`;
}

function renderSupplementalAnswers(items: SupplementalAnswer[]): string {
  if (items.length === 0) {
    return '<p class="small">本时段没有需要日报额外补答的高价值问题。</p>';
  }

  return items
    .map(
      (item) => `
      <section class="card">
        <h3>${escapeHtml(item.question)}</h3>
        <p>${escapeHtml(item.answer)}</p>
      </section>`
    )
    .join("");
}

function renderProposalSuggestions(items: ProposalSuggestion[]): string {
  if (items.length === 0) {
    return '<p class="small">本时段没有需要额外整理成建议方案的半成型想法。</p>';
  }

  return items
    .map(
      (item) => `
      <section class="card">
        <h3>${escapeHtml(item.idea)}</h3>
        <p><strong>当前卡点：</strong>${escapeHtml(item.challenge)}</p>
        <p><strong>建议方案：</strong>${escapeHtml(item.recommendation)}</p>
        <ul>${item.nextSteps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ul>
      </section>`
    )
    .join("");
}

function renderPriorityMemberInsights(items: PriorityMemberInsight[]): string {
  if (items.length === 0) {
    return '<p class="small">本时段没有识别到重点成员的高价值知识信号。</p>';
  }

  return items
    .map(
      (item) => `
      <section class="card">
        <h3>${escapeHtml(item.memberName || item.memberId)}</h3>
        <p><strong>原始信号：</strong>${escapeHtml(item.originalSignal)}</p>
        <p><strong>复述总结：</strong>${escapeHtml(item.restatement)}</p>
        <p><strong>泛化延伸：</strong>${escapeHtml(item.generalization)}</p>
        <ul>${item.extensionQuestions.map((question) => `<li>${escapeHtml(question)}</li>`).join("")}</ul>
      </section>`
    )
    .join("");
}

export function buildReportHtml(title: string, windowLabel: string, result: SummaryResult): string {
  const themesHtml = result.coreThemes
    .map(
      (theme) => `
      <section class="card">
        <h3>${escapeHtml(theme.title)}</h3>
        <p><strong>讨论焦点：</strong>${escapeHtml(theme.focus)}</p>
        <ul>${theme.viewpoints.map((point) => `<li>${escapeHtml(point)}</li>`).join("")}</ul>
        <p><strong>结论：</strong>${escapeHtml(theme.conclusion)}</p>
      </section>`
    )
    .join("");

  const termsHtml = result.termExplanations
    .map(
      (item) => `
      <section class="card">
        <h3>${escapeHtml(item.term)}</h3>
        <p><strong>一句话定义：</strong>${escapeHtml(item.definition)}</p>
        <p><strong>群聊语境：</strong>${escapeHtml(item.contextMeaning)}</p>
        <p><strong>为什么重要：</strong>${escapeHtml(item.whyItMatters)}</p>
        <p><strong>区别点：</strong>${escapeHtml(item.distinction)}</p>
        <p><strong>例子：</strong>${escapeHtml(item.example)}</p>
      </section>`
    )
    .join("");

  return `<!doctype html>
  <html lang="zh-CN">
    <head>
      <meta charset="UTF-8" />
      <title>${escapeHtml(title)}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; color: #1c1c1c; padding: 32px; line-height: 1.7; }
        h1, h2, h3 { color: #13294b; }
        a { color: #1d4ed8; text-decoration: none; }
        .meta { color: #5c6370; margin-bottom: 24px; }
        .card { border: 1px solid #d9e2f2; border-radius: 12px; padding: 16px 20px; margin: 16px 0; background: #f8fbff; }
        ul, ol { padding-left: 20px; }
        .small { color: #6b7280; }
      </style>
    </head>
    <body>
      <h1>${escapeHtml(title)}</h1>
      <p class="meta">时间范围：${escapeHtml(windowLabel)}</p>

      <section class="card">
        <h2>学习概览</h2>
        <p>${escapeHtml(result.learningOverview)}</p>
        <p class="small">${escapeHtml(result.smallTalkNote)}</p>
      </section>

      <section class="card">
        <h2>本时段最值得记住的 3 个点</h2>
        <ol>${result.topTakeaways.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>
      </section>

      <h2>群内已讨论出的重点</h2>
      ${themesHtml || '<p class="small">本时段没有形成足够明确的主题。</p>'}

      <h2>重点成员洞察</h2>
      ${renderPriorityMemberInsights(result.priorityMemberInsights || [])}

      <section class="card">
        <h2>深化理解</h2>
        <p>${escapeHtml(result.deepening)}</p>
      </section>

      <section class="card">
        <h2>值得继续追问的问题</h2>
        <ul>${result.openQuestions.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
      </section>

      <h2>日报补充回答</h2>
      ${renderSupplementalAnswers(result.supplementalAnswers)}

      <h2>半成型想法的建议方案</h2>
      ${renderProposalSuggestions(result.proposalSuggestions)}

      <h2>新潮观点与名词解释</h2>
      ${termsHtml || '<p class="small">本时段未识别出值得单独解释的新概念。</p>'}

      <h2>相关资料补充</h2>
      ${renderEnrichmentCards(result.webEnrichment?.relatedResources || [])}

      <h2>最新背景信息</h2>
      ${renderEnrichmentCards(result.webEnrichment?.latestBackground || [])}

      <h2>延伸阅读</h2>
      ${renderExtendedReading(result.webEnrichment)}
    </body>
  </html>`;
}
