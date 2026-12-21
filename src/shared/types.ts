export type Locale = "pt-BR" | "en" | "es";

export type UserRole = "admin" | "supervisor" | "agent";
export type ChannelType = "whatsapp" | "instagram" | "messenger" | "webchat";
export type RoutingStrategy = "round_robin" | "least_load";
export type ConversationStatus = "open" | "pending" | "resolved";
export type Priority = "low" | "normal" | "high" | "urgent";
export type MessageDirection = "inbound" | "outbound" | "internal" | "system";
export type DeliveryStatus = "received" | "sent" | "failed" | "queued";
export type DealStatus = "open" | "won" | "lost";
export type TaskStatus = "open" | "done" | "canceled";

export interface Company {
  id: string;
  name: string;
  slug: string;
  avatarUrl: string | null;
  planName: string;
  maxUsers: number;
  maxChannels: number;
  maxConversationsMonth: number;
  aiEnabled: boolean;
  aiHandoffKeywords: string[];
  createdAt: string;
}

export interface User {
  id: string;
  companyId: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  avatarUrl: string | null;
  createdAt: string;
}

export interface Department {
  id: string;
  companyId: string;
  name: string;
  routingStrategy: RoutingStrategy;
  maxCapacityPerAgent: number;
  slaFirstResponseMinutes: number;
  businessHours: string;
  archived: boolean;
  memberIds: string[];
  createdAt: string;
}

export interface Channel {
  id: string;
  companyId: string;
  type: ChannelType;
  name: string;
  externalId: string;
  defaultDepartmentId: string | null;
  verifyToken: string | null;
  active: boolean;
  createdAt: string;
}

export interface ContactIdentity {
  id: string;
  channelType: ChannelType;
  externalId: string;
  handle: string | null;
}

export interface Contact {
  id: string;
  companyId: string;
  name: string;
  phone: string | null;
  email: string | null;
  avatarUrl: string | null;
  tags: string[];
  notes: string;
  identities: ContactIdentity[];
  createdAt: string;
  updatedAt: string;
}

export interface Conversation {
  id: string;
  companyId: string;
  contactId: string;
  contactName: string;
  contactAvatarUrl: string | null;
  channelId: string;
  channelName: string;
  channelType: ChannelType;
  departmentId: string | null;
  departmentName: string | null;
  assignedUserId: string | null;
  assignedUserName: string | null;
  status: ConversationStatus;
  priority: Priority;
  tags: string[];
  aiPaused: boolean;
  firstResponseAt: string | null;
  resolvedAt: string | null;
  slaDueAt: string | null;
  lastMessageAt: string;
  lastMessagePreview: string;
  createdAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  direction: MessageDirection;
  senderType: "contact" | "agent" | "system" | "ai";
  senderUserId: string | null;
  senderName: string | null;
  body: string;
  externalId: string | null;
  deliveryStatus: DeliveryStatus;
  deliveryError: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type: "mention" | "assignment" | "transfer";
  conversationId: string | null;
  message: string;
  readAt: string | null;
  createdAt: string;
}

export interface CannedResponse {
  id: string;
  shortcut: string;
  title: string;
  body: string;
  departmentId: string | null;
  createdAt: string;
}

export interface PipelineStage {
  id: string;
  name: string;
  position: number;
  archived: boolean;
}

export interface Deal {
  id: string;
  conversationId: string | null;
  contactId: string;
  contactName: string;
  stageId: string;
  stageName: string;
  title: string;
  valueCents: number;
  probability: number;
  status: DealStatus;
  lossReason: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  integrationSummary?: DealIntegrationSummary;
}

export interface TaskItem {
  id: string;
  conversationId: string | null;
  contactId: string | null;
  contactName: string | null;
  assignedUserId: string | null;
  assignedUserName: string | null;
  title: string;
  notes: string;
  dueAt: string;
  status: TaskStatus;
  completedAt: string | null;
  createdAt: string;
}

export interface ReportSummary {
  period: { from: string; to: string };
  pipeline: {
    openCount: number;
    wonCount: number;
    lostCount: number;
    wonValueCents: number;
    openValueCents: number;
    conversionRate: number;
  };
  service: {
    totalConversations: number;
    resolvedCount: number;
    avgFirstResponseMinutes: number;
    avgResolutionMinutes: number;
    slaMetCount: number;
    slaBreachedCount: number;
    slaRate: number;
  };
  byChannel: Array<{
    channelType: ChannelType;
    conversations: number;
    slaMet: number;
    slaBreached: number;
    avgFirstResponseMinutes: number;
  }>;
  byDepartment: Array<{
    departmentId: string;
    departmentName: string;
    conversations: number;
    slaMet: number;
    slaBreached: number;
    avgFirstResponseMinutes: number;
  }>;
  byAgent: Array<{
    userId: string;
    userName: string;
    conversations: number;
    resolved: number;
    avgFirstResponseMinutes: number;
  }>;
}

export interface PlanUsage {
  planName: string;
  limits: {
    users: number;
    channels: number;
    conversationsMonth: number;
  };
  usage: {
    users: number;
    channels: number;
    conversationsMonth: number;
  };
}

export interface OnboardingState {
  hasChannel: boolean;
  hasDepartmentWithMembers: boolean;
  hasConversation: boolean;
  completed: boolean;
}

export type IntegrationProvider = "nuncia";
export type IntegrationEnvironment = "sandbox" | "production";
export type IntegrationStatus = "active" | "paused";
export type PublicationStatus = "queued" | "published" | "failed" | "paused";

export interface IntegrationItem {
  id: string;
  companyId: string;
  provider: IntegrationProvider;
  baseUrl: string;
  environment: IntegrationEnvironment;
  apiKeyConfigured: boolean;
  apiKeyLast4: string;
  callbackSecretConfigured: boolean;
  callbackUrl: string;
  scope: "events:publish";
  status: IntegrationStatus;
  lastTestAt: string | null;
  lastTestStatus: "ok" | "failed" | null;
  lastTestError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IntegrationPublicationItem {
  id: string;
  companyId: string;
  integrationId: string;
  dealId: string;
  dealTitle: string | null;
  contactId: string;
  conversationId: string | null;
  eventType: string;
  eventId: string;
  idempotencyKey: string;
  correlationId: string;
  environment: IntegrationEnvironment;
  status: PublicationStatus;
  attempts: number;
  lastError: string | null;
  remoteRef: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface IntegrationCallbackItem {
  id: string;
  companyId: string;
  integrationId: string;
  publicationId: string | null;
  dealId: string | null;
  dealTitle: string | null;
  contactId: string | null;
  conversationId: string | null;
  webhookId: string;
  eventType: string;
  summary: string | null;
  receivedAt: string;
}

export interface DealIntegrationSummary {
  status: PublicationStatus | "none";
  count: number;
  publishedCount: number;
  failedCount: number;
  pausedCount: number;
  callbackCount: number;
  lastEventType: string | null;
  lastError: string | null;
}

export type ModuleApiScope = "module:read";

export interface ModuleApiKeyItem {
  id: string;
  companyId: string;
  name: string;
  environment: IntegrationEnvironment;
  keyLast4: string;
  scope: ModuleApiScope;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}
