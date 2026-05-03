import { getTavilyApiKey } from "../config";
import type {
  Env,
  SummaryResult,
  SummaryWebEnrichment,
  WebEnrichmentItem,
  WebEnrichmentSource
} from "../types";

interface TavilySearchResult {
  title?: string;
  url?: string;
  content?: string;
}

interface TavilySearchResponse {
  results?: TavilySearchResult[];
}

export interface SearchPlan {
  topic: string;
  query: string;
  tavilyTopic: "general" | "news";
  includeDomains: string[];
  excludeDomains: string[];
  timeRange?: "day" | "week" | "month" | "year";
}

interface SearchTopicPayload {
  topic: string;
  results: Array<{
    title: string;
    url: string;
    snippet: string;
  }>;
}

const PAPER_DOMAINS = [
  "arxiv.org",
  "openreview.net",
  "aclanthology.org",
  "acm.org",
  "ieeexplore.ieee.org",
  "nature.com",
  "science.org"
];

const LOW_SIGNAL_DOMAINS = [
  "blog.csdn.net",
  "csdn.net",
  "zhihu.com",
  "jianshu.com",
  "51cto.com",
  "cnblogs.com",
  "devpress.csdn.net"
];

const VENDOR_DOMAINS: Array<{ pattern: RegExp; domains: string[] }> = [
  { pattern: /\bopenai\b|gpt|agents sdk/i, domains: ["openai.com", "platform.openai.com"] },
  { pattern: /\banthropic\b|claude/i, domains: ["anthropic.com", "docs.anthropic.com"] },
  { pattern: /\bgoogle\b|gemini/i, domains: ["ai.google.dev", "deepmind.google"] },
  { pattern: /\bcloudflare\b|workers|durable objects/i, domains: ["cloudflare.com", "developers.cloudflare.com"] },
  { pattern: /\bmcp\b|model context protocol/i, domains: ["modelcontextprotocol.io"] },
  { pattern: /\bgithub\b/i, domains: ["github.com", "docs.github.com"] },
  { pattern: /\bvercel\b/i, domains: ["vercel.com", "vercel.com/docs"] }
];

function normalizeTopic(value: string): string | null {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (!cleaned || cleaned.length < 2) {
    return null;
  }
  return cleaned;
}

function pushTopic(target: string[], seen: Set<string>, raw: string): void {
  const normalized = normalizeTopic(raw);
  if (!normalized) {
    return;
  }

  const key = normalized.toLowerCase();
  if (seen.has(key)) {
    return;
  }

  seen.add(key);
  target.push(normalized);
}

export function buildWebEnrichmentTopics(summary: SummaryResult): string[] {
  return dedupeTopics([...buildPriorityTopics(summary), ...buildPrimaryTopics(summary), ...buildBackgroundTopics(summary)]).slice(
    0,
    10
  );
}

function dedupeTopics(topics: string[]): string[] {
  return topics.filter(
    (topic, index, list) => list.findIndex((item) => item.toLowerCase() === topic.toLowerCase()) === index
  );
}

function buildPriorityTopics(summary: SummaryResult): string[] {
  const topics: string[] = [];
  const seen = new Set<string>();

  for (const item of summary.priorityMemberInsights || []) {
    pushTopic(topics, seen, item.generalization);
    item.extensionQuestions.forEach((question) => pushTopic(topics, seen, question));
    pushTopic(topics, seen, item.originalSignal);
  }

  return topics.slice(0, 3);
}

function buildPrimaryTopics(summary: SummaryResult): string[] {
  const topics: string[] = [];
  const seen = new Set<string>();

  summary.termExplanations.forEach((item) => pushTopic(topics, seen, item.term));
  summary.coreThemes.forEach((theme) => pushTopic(topics, seen, theme.title));
  summary.supplementalAnswers.forEach((item) => pushTopic(topics, seen, item.question));
  summary.proposalSuggestions.forEach((item) => pushTopic(topics, seen, item.idea));

  return topics.slice(0, 5);
}

function buildBackgroundTopics(summary: SummaryResult): string[] {
  const topics: string[] = [];
  const seen = new Set<string>();

  summary.topTakeaways.forEach((item) => {
    item
      .split(/[，、,；;。]/)
      .slice(0, 2)
      .forEach((part) => pushTopic(topics, seen, part));
  });

  summary.openQuestions.forEach((item) => pushTopic(topics, seen, item));
  summary.supplementalAnswers.forEach((item) => pushTopic(topics, seen, item.answer));
  summary.proposalSuggestions.forEach((item) => pushTopic(topics, seen, item.recommendation));
  return topics.slice(0, 5);
}

function topicLooksLikePaper(topic: string): boolean {
  return /论文|paper|arxiv|study|research|preprint/i.test(topic);
}

function topicLooksTimeSensitive(topic: string): boolean {
  return /最新|近期|发布|上线|announcement|release|news|动态|进展|生态/i.test(topic);
}

function resolveVendorDomains(topic: string): string[] {
  return VENDOR_DOMAINS.filter((item) => item.pattern.test(topic)).flatMap((item) => item.domains);
}

export function buildSearchPlan(topic: string): SearchPlan {
  const vendorDomains = resolveVendorDomains(topic);
  const isPaper = topicLooksLikePaper(topic);
  const isTimeSensitive = topicLooksTimeSensitive(topic);

  if (isPaper) {
    return {
      topic,
      query: `${topic} official paper arxiv openreview 论文`,
      tavilyTopic: "general",
      includeDomains: PAPER_DOMAINS,
      excludeDomains: LOW_SIGNAL_DOMAINS
    };
  }

  if (isTimeSensitive) {
    return {
      topic,
      query: `${topic} latest official announcement release news`,
      tavilyTopic: "news",
      includeDomains: vendorDomains,
      excludeDomains: LOW_SIGNAL_DOMAINS,
      timeRange: "month"
    };
  }

  return {
    topic,
    query: `${topic} official documentation latest background overview official`,
    tavilyTopic: "general",
    includeDomains: vendorDomains,
    excludeDomains: LOW_SIGNAL_DOMAINS
  };
}

function getHostname(value: string): string {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function domainMatches(hostname: string, domains: string[]): boolean {
  return domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

export function rankSearchResults(results: SearchTopicPayload["results"], plan: SearchPlan): SearchTopicPayload["results"] {
  return [...results].sort((left, right) => {
    const leftScore = scoreResult(left, plan);
    const rightScore = scoreResult(right, plan);
    return rightScore - leftScore;
  });
}

function scoreResult(
  result: { title: string; url: string; snippet: string },
  plan: SearchPlan
): number {
  const hostname = getHostname(result.url);
  const title = result.title.toLowerCase();
  const snippet = result.snippet.toLowerCase();
  const topic = plan.topic.toLowerCase();

  let score = 0;

  if (domainMatches(hostname, plan.includeDomains)) {
    score += 12;
  }

  if (domainMatches(hostname, PAPER_DOMAINS)) {
    score += 8;
  }

  if (domainMatches(hostname, LOW_SIGNAL_DOMAINS)) {
    score -= 8;
  }

  if (title.includes(topic)) {
    score += 4;
  }

  if (snippet.includes(topic)) {
    score += 2;
  }

  if (/official|documentation|docs|announcement|paper|research/i.test(result.title)) {
    score += 3;
  }

  return score;
}

async function fetchJsonWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

async function searchTopic(env: Env, plan: SearchPlan): Promise<SearchTopicPayload | null> {
  const apiKey = getTavilyApiKey(env);
  if (!apiKey) {
    return null;
  }

  const response = await fetchJsonWithTimeout(
    "https://api.tavily.com/search",
    {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        api_key: apiKey,
        query: plan.query,
        topic: plan.tavilyTopic,
        search_depth: "basic",
        max_results: 5,
        include_answer: false,
        include_raw_content: false,
        include_domains: plan.includeDomains,
        exclude_domains: plan.excludeDomains,
        time_range: plan.timeRange
      })
    },
    8000
  );

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Tavily request failed for "${plan.topic}": ${response.status} ${body}`);
  }

  const payload = (await response.json()) as TavilySearchResponse;
  const results = (payload.results || [])
    .map((item) => ({
      title: item.title?.trim() || "",
      url: item.url?.trim() || "",
      snippet: item.content?.replace(/\s+/g, " ").trim() || ""
    }))
    .filter((item) => item.title && item.url && item.snippet);

  if (results.length === 0) {
    return null;
  }

  return {
    topic: plan.topic,
    results: rankSearchResults(results, plan).slice(0, 3)
  };
}

function summarizeSnippets(payload: SearchTopicPayload): string {
  const summary = payload.results
    .map((result) => result.snippet)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  if (summary.length <= 180) {
    return summary;
  }

  return `${summary.slice(0, 177).trim()}...`;
}

function toEnrichmentItem(payload: SearchTopicPayload): WebEnrichmentItem {
  return {
    topic: payload.topic,
    summary: summarizeSnippets(payload),
    sources: payload.results.map((item) => ({ title: item.title, url: item.url }))
  };
}

function dedupeReading(items: SearchTopicPayload[]): WebEnrichmentSource[] {
  const seen = new Set<string>();

  return items
    .flatMap((item) => item.results.map((result) => ({ title: result.title, url: result.url })))
    .filter((item) => {
      const key = item.url.toLowerCase();
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .slice(0, 6);
}

async function searchTopics(env: Env, topics: string[]): Promise<SearchTopicPayload[]> {
  const plans = topics.map((topic) => buildSearchPlan(topic));
  const settled = await Promise.allSettled(plans.map((plan) => searchTopic(env, plan)));

  return settled.flatMap((result) => {
    if (result.status === "fulfilled" && result.value) {
      return [result.value];
    }

    if (result.status === "rejected") {
      console.warn("web_enrichment_search_failed", String(result.reason));
    }

    return [];
  });
}

export async function generateWebEnrichment(env: Env, summary: SummaryResult): Promise<SummaryWebEnrichment | undefined> {
  if (!getTavilyApiKey(env)) {
    return undefined;
  }

  const primaryTopics = dedupeTopics([...buildPriorityTopics(summary), ...buildPrimaryTopics(summary)]).slice(0, 7);
  const backgroundTopics = buildBackgroundTopics(summary);

  if (primaryTopics.length === 0 && backgroundTopics.length === 0) {
    return undefined;
  }

  const [primaryResults, backgroundResults] = await Promise.all([
    searchTopics(env, primaryTopics),
    searchTopics(env, backgroundTopics)
  ]);

  const relatedResources = primaryResults.slice(0, 3).map(toEnrichmentItem);
  const latestBackground = backgroundResults.slice(0, 3).map(toEnrichmentItem);
  const extendedReading = dedupeReading([...primaryResults, ...backgroundResults]);

  if (relatedResources.length === 0 && latestBackground.length === 0 && extendedReading.length === 0) {
    return undefined;
  }

  return {
    relatedResources,
    latestBackground,
    extendedReading
  };
}
