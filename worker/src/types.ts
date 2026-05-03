export type JobType = "afternoon" | "night";

export interface Env {
  DB: D1Database;
  AGENT_TOKEN: string;
  VOLCENGINE_API_KEY: string;
  VOLCENGINE_MODEL: string;
  VOLCENGINE_CHAT_MODEL?: string;
  VOLCENGINE_BASE_URL?: string;
  REPORT_RECIPIENT_QQ?: string;
  MONITORED_GROUP_ID?: string;
  MONITORED_GROUP_NAME?: string;
  TIMEZONE?: string;
  TAVILY_API_KEY?: string;
  BROWSER?: Fetcher;
}

export interface IngestMessagePayload {
  group_id: string;
  group_name: string;
  message_id: string;
  user_id: string;
  user_name: string;
  text: string;
  raw_event: unknown;
  sent_at: string;
}

export interface SummaryTermExplanation {
  term: string;
  definition: string;
  contextMeaning: string;
  whyItMatters: string;
  distinction: string;
  example: string;
}

export interface WebEnrichmentSource {
  title: string;
  url: string;
}

export interface WebEnrichmentItem {
  topic: string;
  summary: string;
  sources: WebEnrichmentSource[];
}

export interface SummaryWebEnrichment {
  relatedResources: WebEnrichmentItem[];
  latestBackground: WebEnrichmentItem[];
  extendedReading: WebEnrichmentSource[];
}

export interface SupplementalAnswer {
  question: string;
  answer: string;
}

export interface ProposalSuggestion {
  idea: string;
  challenge: string;
  recommendation: string;
  nextSteps: string[];
}

export interface SummaryMessage {
  sender_id: string;
  sender_name: string;
  content_text: string;
  sent_at: string;
}

export interface PriorityMemberInsight {
  memberId: string;
  memberName: string;
  originalSignal: string;
  restatement: string;
  generalization: string;
  extensionQuestions: string[];
}

export interface SummaryResult {
  learningOverview: string;
  topTakeaways: string[];
  coreThemes: Array<{
    title: string;
    focus: string;
    viewpoints: string[];
    conclusion: string;
  }>;
  deepening: string;
  openQuestions: string[];
  smallTalkNote: string;
  supplementalAnswers: SupplementalAnswer[];
  proposalSuggestions: ProposalSuggestion[];
  termExplanations: SummaryTermExplanation[];
  priorityMemberInsights: PriorityMemberInsight[];
  webEnrichment?: SummaryWebEnrichment;
}

export interface PendingSummaryJobRecord {
  summary_job_id: number;
  job_type: JobType;
  window_start: string;
  window_end: string;
  status: string;
}

export interface PreparedSummaryJobRecord {
  summary_job_id: number;
  status: string;
}

export interface DeliveryTaskRecord {
  id: number;
  summary_job_id: number;
  recipient_qq: string;
  text_payload: string;
  status: string;
}

export interface GroupChatPayload {
  group_id: string;
  message_id: string;
  user_id: string;
  user_name: string;
  prompt: string;
  mode?: "text" | "taffy_text";
}

export interface ChatHistoryTurn {
  user_prompt: string;
  assistant_reply: string;
  created_at: string;
}
