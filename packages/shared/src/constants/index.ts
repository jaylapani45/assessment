/**
 * Application-wide constants and configuration values
 */

export const APP_CONFIG = {
  /** Minimum confidence score to use a KB answer without escalation */
  MIN_CONFIDENCE_THRESHOLD: 0.75,

  /** Maximum time (ms) to wait for AI response before timeout */
  AI_RESPONSE_TIMEOUT: 10000,

  /** Default priority for new help requests */
  DEFAULT_PRIORITY: 'medium' as const,

  /** Maximum length for customer questions */
  MAX_QUESTION_LENGTH: 1000,

  /** Maximum context length to store */
  MAX_CONTEXT_LENGTH: 2000,
} as const;

export const FIRESTORE_COLLECTIONS = {
  HELP_REQUESTS: 'helpRequests',
  KNOWLEDGE_BASE: 'knowledgeBase',
  SESSIONS: 'sessions',
} as const;

export const ERROR_MESSAGES = {
  FIREBASE_NOT_INITIALIZED: 'Firebase has not been initialized',
  INVALID_HELP_REQUEST: 'Invalid help request data',
  HELP_REQUEST_NOT_FOUND: 'Help request not found',
  KB_ENTRY_NOT_FOUND: 'Knowledge base entry not found',
  AI_SERVICE_ERROR: 'AI service encountered an error',
  LIVEKIT_CONNECTION_ERROR: 'Failed to connect to LiveKit',
} as const;

export const SUCCESS_MESSAGES = {
  HELP_REQUEST_CREATED: 'Help request created successfully',
  HELP_REQUEST_ANSWERED: 'Help request answered successfully',
  KB_ENTRY_CREATED: 'Knowledge base entry created successfully',
  KB_ENTRY_UPDATED: 'Knowledge base entry updated successfully',
} as const;
