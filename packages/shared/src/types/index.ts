import { z } from 'zod';

/**
 * Status of a help request in the escalation workflow
 */
export enum HelpRequestStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  ANSWERED = 'answered',
  RESOLVED = 'resolved',
}

/**
 * Priority level for help requests
 */
export enum Priority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

/**
 * Zod schema for HelpRequest validation
 */
export const HelpRequestSchema = z.object({
  id: z.string(),
  question: z.string().min(1),
  context: z.string().optional(),
  status: z.nativeEnum(HelpRequestStatus),
  priority: z.nativeEnum(Priority),
  customerId: z.string().optional(),
  sessionId: z.string(),
  answer: z.string().optional(),
  answeredBy: z.string().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
  answeredAt: z.date().optional(),
});

/**
 * Interface representing a help request from a customer
 * that needs supervisor attention
 */
export type HelpRequest = z.infer<typeof HelpRequestSchema>;

/**
 * Zod schema for KnowledgeBase entry validation
 */
export const KnowledgeBaseEntrySchema = z.object({
  id: z.string(),
  question: z.string().min(1),
  answer: z.string().min(1),
  category: z.string().optional(),
  keywords: z.array(z.string()),
  sourceHelpRequestId: z.string().optional(),
  confidence: z.number().min(0).max(1),
  usageCount: z.number().default(0),
  createdAt: z.date(),
  updatedAt: z.date(),
  lastUsedAt: z.date().optional(),
});

/**
 * Interface representing a learned knowledge base entry
 * that the AI can use to answer future questions
 */
export type KnowledgeBaseEntry = z.infer<typeof KnowledgeBaseEntrySchema>;

/**
 * Zod schema for ConversationSession validation
 */
export const ConversationSessionSchema = z.object({
  id: z.string(),
  customerId: z.string().optional(),
  startedAt: z.date(),
  endedAt: z.date().optional(),
  messagesCount: z.number().default(0),
  escalationsCount: z.number().default(0),
  resolvedCount: z.number().default(0),
  liveKitRoomId: z.string(),
});

/**
 * Interface representing a conversation session between
 * the AI and a customer
 */
export type ConversationSession = z.infer<typeof ConversationSessionSchema>;

/**
 * Request to create a new help request
 */
export interface CreateHelpRequestInput {
  question: string;
  context?: string;
  priority?: Priority;
  customerId?: string;
  sessionId: string;
}

/**
 * Request to update a help request (e.g., provide an answer)
 */
export interface UpdateHelpRequestInput {
  id: string;
  answer?: string;
  status?: HelpRequestStatus;
  answeredBy?: string;
}

/**
 * Request to search the knowledge base
 */
export interface SearchKnowledgeBaseInput {
  query: string;
  limit?: number;
  minConfidence?: number;
}

/**
 * Response from AI reasoning about a customer question
 */
export interface AIReasoningResponse {
  canAnswer: boolean;
  answer?: string;
  confidence: number;
  needsEscalation: boolean;
  suggestedPriority?: Priority;
  reasoning: string;
}
