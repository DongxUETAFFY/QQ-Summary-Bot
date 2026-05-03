export interface NapCatGroupEvent {
  post_type: string;
  message_type?: string;
  group_id?: number | string;
  message_id?: number | string;
  user_id?: number | string;
  sender?: {
    nickname?: string;
    card?: string;
  };
  raw_message?: string;
  message?: unknown;
  time?: number;
}

export interface DeliveryTask {
  id: number;
  summary_job_id: number;
  recipient_qq: string;
  text_payload: string;
  pdf_url: string;
}

export type JobType = "afternoon" | "night";

export interface SummaryMessage {
  sender_id: string;
  sender_name: string;
  content_text: string;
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

export interface SummaryWebEnrichmentSource {
  title: string;
  url: string;
}

export interface SummaryWebEnrichmentItem {
  topic: string;
  summary: string;
  sources: SummaryWebEnrichmentSource[];
}

export interface SummaryWebEnrichment {
  relatedResources: SummaryWebEnrichmentItem[];
  latestBackground: SummaryWebEnrichmentItem[];
  extendedReading: SummaryWebEnrichmentSource[];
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

export interface PreparedSummaryJob {
  summary_job_id: number;
  job_type: JobType;
  window_label: string;
  status?: string;
  already_completed?: boolean;
  messages: SummaryMessage[];
}

export interface PendingSummaryJob {
  summary_job_id: number;
  job_type: JobType;
  window_start: string;
  window_end: string;
  status: string;
}

export interface GroupChatCommandPayload {
  group_id: string;
  message_id: string;
  user_id: string;
  user_name: string;
  prompt: string;
  mode: "text" | "taffy_text";
}

export interface ServerConfig {
  port: number;
  workerBaseUrl: string;
  agentToken: string;
  monitoredGroupId: string;
  recipientQQ: string;
  napCatBaseUrl: string;
  napCatAccessToken?: string;
  pollIntervalMs: number;
  downloadDir: string;
  botQQ: string;
  volcengineApiKey?: string;
  volcengineModel?: string;
  volcengineBaseUrl: string;
  summaryCheckIntervalMs: number;
  priorityMemberIds: Set<string>;
}
