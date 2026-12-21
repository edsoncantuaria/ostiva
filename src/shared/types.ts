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
