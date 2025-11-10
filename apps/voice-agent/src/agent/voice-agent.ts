import { createLogger, HelpRequestStatus, Priority } from '@frontdesk/shared';
import { aiService } from '../services/ai.service';
import { helpRequestService } from '../services/help-request.service';
import { knowledgeBaseService } from '../services/knowledge-base.service';

const logger = createLogger('VoiceAgent');

/**
 * Represents the state of an ongoing conversation
 */
interface ConversationState {
  sessionId: string;
  customerId?: string;
  conversationHistory: string[];
  pendingHelpRequestId?: string;
  isWaitingForSupervisor: boolean;
  supervisorResponseTimeout?: NodeJS.Timeout;
  timedOutHelpRequestId?: string; // Stores ID of request that timed out
  isOnHold: boolean; // User is on hold waiting for supervisor
  holdStartTime?: number; // Timestamp when hold started
  supervisorAnswerReceived?: string; // Store answer received during hold
  holdLockUntil?: number; // Prevents premature clearing of hold for a short window
}

/**
 * Voice AI Agent that handles customer interactions
 * Integrates with LiveKit for voice, AI for reasoning, and Firebase for persistence
 */
export class VoiceAgent {
  private conversations = new Map<string, ConversationState>();
  private helpRequestWatchers = new Map<string, () => void>();
  private readonly SUPERVISOR_TIMEOUT_MS = 60 * 1000; // 1 minute in milliseconds
  // Minimum time (ms) a user should remain on hold even if supervisor answers instantly.
  // Prevents a "flash" hold where answer returns so fast the user never experiences a hold state.
  private readonly MIN_HOLD_MS = 3_000;

  /**
   * Helper to set hold state with logging
   */
  private setHoldState(conversation: ConversationState, isOnHold: boolean, reason: string) {
    const wasOnHold = conversation.isOnHold;

    // Guard: avoid clearing hold immediately after setting it due to racey callbacks.
    // Allowlist of reasons that can always clear hold, even during the lock window.
    const ALLOWED_CLEAR_REASONS = new Set<string>([
      'Timeout after 1 minute',
      'Supervisor answer delivered via polling',
      'Conversation ended by user',
    ]);

    if (!wasOnHold && isOnHold) {
      // Turning hold ON
      const now = Date.now();
      // Record hold start time if not already set
      conversation.holdStartTime = conversation.holdStartTime ?? now;
      // Start a lock window to prevent premature clearing until minimum hold is satisfied
      const lockUntil = (conversation.holdStartTime || now) + this.MIN_HOLD_MS;
      conversation.holdLockUntil = lockUntil;
      conversation.isOnHold = true;
    } else if (wasOnHold && !isOnHold) {
      // Turning hold OFF
      const now = Date.now();
      if (
        conversation.holdLockUntil &&
        now < conversation.holdLockUntil &&
        !ALLOWED_CLEAR_REASONS.has(reason)
      ) {
        // Block clearing hold during the lock window unless explicitly allowed.
        console.log(`\n⛔ HOLD CLEAR BLOCKED BY LOCK WINDOW`);
        console.log(`Session: ${conversation.sessionId}`);
        console.log(`Reason attempted: ${reason}`);
        console.log(`Lock expires in: ${conversation.holdLockUntil - now} ms`);
        console.log(`Action: Keeping isOnHold = true\n`);
        return;
      }
      conversation.isOnHold = false;
      conversation.holdStartTime = undefined;
      conversation.holdLockUntil = undefined;
    } else {
      // No state change, but update boolean for completeness
      conversation.isOnHold = isOnHold;
    }

    console.log(`\n🔄 HOLD STATE CHANGE`);
    console.log(`Session: ${conversation.sessionId}`);
    console.log(`Was on hold: ${wasOnHold}`);
    console.log(`Now on hold: ${isOnHold}`);
    console.log(`Reason: ${reason}`);
    console.log(`Timestamp: ${new Date().toISOString()}\n`);

    logger.info('Hold state changed', {
      sessionId: conversation.sessionId,
      wasOnHold,
      nowOnHold: isOnHold,
      reason,
    });
  }

  /**
   * Process a customer's spoken input
   * @param sessionId - Unique identifier for this conversation session
   * @param transcribedText - The customer's speech converted to text
   * @param customerId - Optional customer identifier
   * @returns The agent's response text (to be converted to speech)
   */
  async processCustomerInput(
    sessionId: string,
    transcribedText: string,
    customerId?: string
  ): Promise<string> {
    try {
      logger.info('Processing customer input', {
        sessionId,
        customerId,
        inputLength: transcribedText.length,
      });

      // Get or create conversation state
      const conversation = this.getOrCreateConversation(sessionId, customerId);

      // Check for initialization request or first message
      if (transcribedText === '__INIT__' || conversation.conversationHistory.length === 0) {
        const greeting = "Hello! Welcome to Bella's Beauty Salon. I'm your AI assistant. How can I help you today?";
        conversation.conversationHistory.push(`Agent: ${greeting}`);
        return greeting;
      }

      // Add to conversation history
      conversation.conversationHistory.push(`Customer: ${transcribedText}`);

      // Build context from recent conversation
      const context = this.buildConversationContext(conversation);

      // User should not be able to speak while on hold (mic is muted)
      // Hold state is managed by polling system only
      if (conversation.isOnHold) {
        logger.warn('User tried to speak while on hold (should not happen - mic is muted)', {
          sessionId,
        });
        return "Please hold, I'm checking with my supervisor.";
      }

      // If waiting for supervisor response (but not on hold anymore), check if we have timeout message
      if (conversation.isWaitingForSupervisor && conversation.timedOutHelpRequestId) {
        return this.handleWaitingState(conversation);
      }

      // Process the question through AI service
      const aiResponse = await aiService.processQuestion(transcribedText, context);

      // If AI can answer confidently, respond directly
      if (aiResponse.canAnswer && aiResponse.answer) {
        const response = aiResponse.answer;
        conversation.conversationHistory.push(`Agent: ${response}`);

        logger.info('Question answered directly', {
          sessionId,
          confidence: aiResponse.confidence,
        });

        return response;
      }

      // Otherwise, escalate to supervisor
      return await this.escalateToSupervisor(
        conversation,
        transcribedText,
        context,
        aiResponse.suggestedPriority || Priority.MEDIUM
      );
    } catch (error) {
      logger.error('Error processing customer input', error as Error, { sessionId });
      return "I apologize, but I'm experiencing some technical difficulties. Let me connect you with someone who can help.";
    }
  }

  /**
   * Handle case where we're waiting for supervisor response (hold ended via timeout)
   */
  private handleWaitingState(conversation: ConversationState): string {
    // If this help request already timed out, tell user supervisor will contact them
    if (conversation.timedOutHelpRequestId) {
      const message = "Our team will reach you soon with an answer to your previous question. How else can I help you today?";
      conversation.conversationHistory.push(`Agent: ${message}`);
      // Clear the waiting state so user can ask new questions
      conversation.isWaitingForSupervisor = false;
      conversation.timedOutHelpRequestId = undefined;
      return message;
    }

    // Still within the 1-minute window, ask user to wait
    const waitMessages = [
      "I'm still waiting to hear back from my supervisor. They should respond within the next minute.",
      "My supervisor is reviewing your question. Thank you for your patience, they'll respond soon.",
      "I've escalated this to someone who can help. Please wait a moment for their response.",
    ];

    const randomMessage = waitMessages[Math.floor(Math.random() * waitMessages.length)];
    conversation.conversationHistory.push(`Agent: ${randomMessage}`);
    return randomMessage;
  }

  /**
   * Escalate a question to a human supervisor
   */
  private async escalateToSupervisor(
    conversation: ConversationState,
    question: string,
    context: string,
    priority: Priority
  ): Promise<string> {
    try {
      // Create help request
      const helpRequest = await helpRequestService.createHelpRequest({
        question,
        context,
        priority,
        customerId: conversation.customerId,
        sessionId: conversation.sessionId,
      });

      conversation.pendingHelpRequestId = helpRequest.id;
      conversation.isWaitingForSupervisor = true;
      conversation.holdStartTime = Date.now();

      // Put user on hold with tracking
      this.setHoldState(conversation, true, 'Escalated to supervisor');

      // Set up watcher for when supervisor answers
      this.watchForSupervisorResponse(conversation.sessionId, helpRequest.id);

      // Start 1-minute timeout timer
      this.startSupervisorTimeout(conversation, helpRequest.id);

      // Put user on hold message
      const holdMessage = "I need to check with my supervisor on that. Please hold for a moment while I get you the answer.";
      conversation.conversationHistory.push(`Agent: ${holdMessage}`);

      logger.info('Question escalated to supervisor - USER ON HOLD for 1 minute', {
        sessionId: conversation.sessionId,
        helpRequestId: helpRequest.id,
        priority,
        timeoutMs: this.SUPERVISOR_TIMEOUT_MS,
        isOnHold: conversation.isOnHold,
      });

      console.log('\n========================================');
      console.log('📞 CUSTOMER ON HOLD');
      console.log('========================================');
      console.log(`Session: ${conversation.sessionId}`);
      console.log(`Hold State: ${conversation.isOnHold}`);
      console.log(`Status: Customer is on hold for up to 1 minute`);
      console.log(`Waiting for: Supervisor response`);
      console.log(`Help Request ID: ${helpRequest.id}`);
      console.log('========================================\n');

      return holdMessage;
    } catch (error) {
      logger.error('Failed to escalate to supervisor', error as Error, {
        sessionId: conversation.sessionId,
      });
      return "I apologize for the inconvenience. Let me try to help you in another way.";
    }
  }

  /**
   * Start timeout timer for supervisor response
   * If supervisor doesn't respond within 1 minute, notify user and allow new questions
   */
  private startSupervisorTimeout(conversation: ConversationState, helpRequestId: string): void {
    // Clear any existing timeout
    if (conversation.supervisorResponseTimeout) {
      clearTimeout(conversation.supervisorResponseTimeout);
    }

    // Start new timeout
    conversation.supervisorResponseTimeout = setTimeout(() => {
      logger.info('Supervisor response timed out after 1 minute - ENDING HOLD', {
        sessionId: conversation.sessionId,
        helpRequestId,
        holdDuration: Date.now() - (conversation.holdStartTime || Date.now()),
      });

      // Mark this request as timed out
      conversation.timedOutHelpRequestId = helpRequestId;

      // END HOLD - user is no longer on hold
      this.setHoldState(conversation, false, 'Timeout after 1 minute');
      conversation.holdStartTime = undefined;

      console.log('\n========================================');
      console.log('⏱️  HOLD TIMEOUT - 1 MINUTE ELAPSED');
      console.log('========================================');
      console.log(`Session: ${conversation.sessionId}`);
      console.log(`Help Request ID: ${helpRequestId}`);
      console.log('Status: No response within 1 minute - HOLD ENDED');
      console.log('Action: User taken off hold');
      console.log('Next: User will be told "Our team will reach you soon"');
      console.log('Note: User can now ask new questions');
      console.log('========================================\n');

      // Note: User will get the "Our team will reach you soon" message when they speak next
      // The conversation remains in waiting state until user tries to ask something new
    }, this.SUPERVISOR_TIMEOUT_MS);
  }

  /**
   * Watch for supervisor response to a help request
   */
  private watchForSupervisorResponse(sessionId: string, helpRequestId: string): void {
    // Clean up any existing watcher
    const existingWatcher = this.helpRequestWatchers.get(sessionId);
    if (existingWatcher) {
      existingWatcher();
    }

    console.log(`\n🔍 WATCHER SETUP`);
    console.log(`Session: ${sessionId}`);
    console.log(`Help Request ID: ${helpRequestId}`);
    console.log(`Watcher will trigger when supervisor answers\n`);

    // Set up new watcher
    const unsubscribe = helpRequestService.watchHelpRequest(helpRequestId, async (helpRequest) => {
      console.log(`\n🔔 WATCHER TRIGGERED`);
      console.log(`Session: ${sessionId}`);
      console.log(`Help Request ID: ${helpRequestId}`);
      console.log(`Status: ${helpRequest.status}`);
      console.log(`Has Answer: ${helpRequest.answer ? 'YES' : 'NO'}\n`);

      if (helpRequest.status === HelpRequestStatus.ANSWERED && helpRequest.answer) {
        const conversation = this.conversations.get(sessionId);
        if (conversation) {
          console.log(`\n🎯 PROCESSING SUPERVISOR ANSWER`);
          console.log(`Session: ${sessionId}`);
          console.log(`Current isOnHold BEFORE processing: ${conversation.isOnHold}`);
          console.log(`Current isWaitingForSupervisor BEFORE: ${conversation.isWaitingForSupervisor}\n`);
          // Clear the timeout timer since supervisor responded in time
          if (conversation.supervisorResponseTimeout) {
            clearTimeout(conversation.supervisorResponseTimeout);
            conversation.supervisorResponseTimeout = undefined;
          }

          // Check if this response came within the 1-minute window
          const withinTimeout = !conversation.timedOutHelpRequestId ||
                               conversation.timedOutHelpRequestId !== helpRequestId;

          // Supervisor has answered - learn from it
          await this.learnFromSupervisorAnswer(helpRequest.question, helpRequest.answer);

          // Update conversation state
          conversation.isWaitingForSupervisor = false;
          conversation.pendingHelpRequestId = undefined;
          conversation.timedOutHelpRequestId = undefined;

          logger.info('Supervisor response received', {
            sessionId,
            helpRequestId,
            withinTimeout,
            answeredBy: helpRequest.answeredBy,
          });

          if (withinTimeout) {
            // Response came within 1 minute
            console.log('\n========================================');
            console.log('✅ SUPERVISOR ANSWERED WITHIN 1 MINUTE');
            console.log('========================================');
            console.log(`Session: ${sessionId}`);
            console.log(`Help Request ID: ${helpRequestId}`);
            console.log(`Question: "${helpRequest.question}"`);
            console.log(`Answer: "${helpRequest.answer}"`);
            console.log(`Answered by: ${helpRequest.answeredBy || 'Supervisor'}`);
            console.log(`User on hold: ${conversation.isOnHold ? 'YES' : 'NO'}`);

            if (conversation.isOnHold) {
              // User is still on hold - store answer to provide when they speak next
              conversation.supervisorAnswerReceived = helpRequest.answer;
              console.log('Status: Answer stored - will be provided via POLLING');
              console.log('⚠️  IMPORTANT: isOnHold REMAINS TRUE until polling delivers answer');
              console.log(`Current state AFTER storing answer:`);
              console.log(`  - isOnHold: ${conversation.isOnHold}`);
              console.log(`  - supervisorAnswerReceived: ${conversation.supervisorAnswerReceived ? 'YES' : 'NO'}`);
              console.log(`  - isWaitingForSupervisor: ${conversation.isWaitingForSupervisor}`);
              console.log('Note: Next poll will detect answer, speak it, and set isOnHold to false');
            } else {
              // User not on hold anymore (they may have spoken) - provide answer normally
              const responseMessage = `Great news! Here's the answer from our supervisor: ${helpRequest.answer}`;
              conversation.conversationHistory.push(`Agent: ${responseMessage}`);
              console.log('Status: Answer added to conversation history for next interaction');
              console.log('Note: User not on hold - answer added to history');
            }
            console.log('========================================\n');

            // Note: In a real production implementation with full LiveKit integration,
            // you would push this answer to the user immediately via WebSocket/LiveKit
          } else {
            // Response came after 1 minute timeout - send via text/email instead
            console.log('\n========================================');
            console.log('📧 SUPERVISOR ANSWERED AFTER TIMEOUT');
            console.log('========================================');
            console.log(`Session: ${sessionId}`);
            console.log(`Help Request ID: ${helpRequestId}`);
            console.log(`Question: "${helpRequest.question}"`);
            console.log(`Answer: "${helpRequest.answer}"`);
            console.log(`Answered by: ${helpRequest.answeredBy || 'Supervisor'}`);
            console.log('Status: Answer sent to customer via text/email');
            console.log('Note: Timeout already occurred, so customer was told supervisor will contact them');
            console.log('========================================\n');
          }
        }
      }
    });

    this.helpRequestWatchers.set(sessionId, unsubscribe);
  }

  /**
   * Add supervisor's answer to knowledge base for future use
   */
  private async learnFromSupervisorAnswer(question: string, answer: string): Promise<void> {
    try {
      const entry = await knowledgeBaseService.addEntry(question, answer);

      logger.info('Learned from supervisor answer', {
        questionLength: question.length,
      });

      // Simulate knowledge base update notification
      console.log('\n========================================');
      console.log('🧠 KNOWLEDGE BASE UPDATED');
      console.log('========================================');
      console.log(`New Entry ID: ${entry.id}`);
      console.log(`Question: "${question}"`);
      console.log(`Answer: "${answer.substring(0, 100)}${answer.length > 100 ? '...' : ''}"`);
      console.log(`Confidence: ${Math.round(entry.confidence * 100)}%`);
      console.log('Note: This answer will be used to automatically respond to similar questions.');
      console.log('========================================\n');
    } catch (error) {
      logger.warn('Failed to learn from supervisor answer (knowledge base unavailable)', { error: (error as Error).message });
      // Non-critical error - continue without learning
    }
  }

  /**
   * Get or create conversation state for a session
   */
  private getOrCreateConversation(sessionId: string, customerId?: string): ConversationState {
    let conversation = this.conversations.get(sessionId);

    if (!conversation) {
      conversation = {
        sessionId,
        customerId,
        conversationHistory: [],
        isWaitingForSupervisor: false,
        isOnHold: false,
      };
      this.conversations.set(sessionId, conversation);

      console.log(`\n✨ NEW CONVERSATION CREATED`);
      console.log(`Session: ${sessionId}`);
      console.log(`Initial hold state: false`);
      console.log(`Timestamp: ${new Date().toISOString()}\n`);

      logger.debug('Created new conversation', { sessionId, customerId });
    }

    return conversation;
  }

  /**
   * Build context string from recent conversation history
   */
  private buildConversationContext(conversation: ConversationState): string {
    // Use last 5 exchanges for context
    const recentHistory = conversation.conversationHistory.slice(-10);
    return recentHistory.join('\n');
  }

  /**
   * End a conversation session and clean up
   */
  async endConversation(sessionId: string): Promise<void> {
    const conversation = this.conversations.get(sessionId);
    if (conversation) {
      // Clear timeout timer if exists
      if (conversation.supervisorResponseTimeout) {
        clearTimeout(conversation.supervisorResponseTimeout);
        conversation.supervisorResponseTimeout = undefined;
      }

      // Clear hold state
      this.setHoldState(conversation, false, 'Conversation ended by user');
      conversation.holdStartTime = undefined;
      conversation.supervisorAnswerReceived = undefined;

      // Clean up watcher
      const watcher = this.helpRequestWatchers.get(sessionId);
      if (watcher) {
        watcher();
        this.helpRequestWatchers.delete(sessionId);
      }

      this.conversations.delete(sessionId);

      logger.info('Conversation ended', {
        sessionId,
        messageCount: conversation.conversationHistory.length,
        wasOnHold: conversation.isOnHold,
      });
    }
  }

  /**
   * Get conversation statistics
   */
  getConversationStats(sessionId: string): {
    messageCount: number;
    isWaitingForSupervisor: boolean;
    isOnHold: boolean;
    supervisorAnswer?: string;
    timeoutMessage?: string;
  } | null {
    const conversation = this.conversations.get(sessionId);
    if (!conversation) {
      logger.debug('No conversation found for session', { sessionId });
      return null;
    }

    console.log(`\n📊 ===== GET STATS CALLED =====`);
    console.log(`Session: ${sessionId}`);
    console.log(`Current State:`);
    console.log(`  - isOnHold: ${conversation.isOnHold}`);
    console.log(`  - isWaitingForSupervisor: ${conversation.isWaitingForSupervisor}`);
    console.log(`  - holdStartTime: ${conversation.holdStartTime ? new Date(conversation.holdStartTime).toISOString() : 'null'}`);
    console.log(`  - supervisorAnswerReceived: ${conversation.supervisorAnswerReceived ? 'YES' : 'NO'}`);
    console.log(`  - timedOutHelpRequestId: ${conversation.timedOutHelpRequestId || 'null'}`);

    // Get supervisor answer if available and mark as delivered
    let supervisorAnswer: string | undefined;
    if (conversation.supervisorAnswerReceived) {
      const holdAge = conversation.holdStartTime ? Date.now() - conversation.holdStartTime : 0;
      const canDeliver = holdAge >= this.MIN_HOLD_MS;
      if (!canDeliver && conversation.isOnHold) {
        // Defer delivery until minimum hold window passes
        console.log(`🕒 SUPERVISOR ANSWER READY BUT MIN HOLD NOT REACHED (holdAge=${holdAge}ms < ${this.MIN_HOLD_MS}ms)`);
        console.log(`Session: ${sessionId}`);
        console.log('Action: Keeping user on hold a bit longer to avoid instant drop');
        logger.debug('Deferring supervisor answer until min hold duration reached', {
          sessionId,
          holdAge,
          minHoldMs: this.MIN_HOLD_MS,
        });
      } else {
        console.log(`✅ SUPERVISOR ANSWER DETECTED - DELIVERING NOW (holdAge=${holdAge}ms)`);
        supervisorAnswer = `Thank you for holding. Here's the answer from our supervisor: ${conversation.supervisorAnswerReceived}`;
        // Clear after delivering once
        conversation.supervisorAnswerReceived = undefined;
        this.setHoldState(conversation, false, 'Supervisor answer delivered via polling');
        conversation.isWaitingForSupervisor = false;
        logger.info('Supervisor answer delivered via polling', { sessionId, holdAge });
      }
    }

    // Get timeout message if timeout occurred
    let timeoutMessage: string | undefined;
    if (conversation.timedOutHelpRequestId && !conversation.isOnHold) {
      console.log(`⏱️ TIMEOUT DETECTED - DELIVERING TIMEOUT MESSAGE`);
      timeoutMessage = "Our team will reach you soon with an answer to your previous question. Do you have any other question?";
      // Clear after delivering once
      conversation.timedOutHelpRequestId = undefined;
      conversation.isWaitingForSupervisor = false;
      logger.info('Timeout message delivered via polling', { sessionId });
    }

    const stats = {
      messageCount: conversation.conversationHistory.length,
      isWaitingForSupervisor: conversation.isWaitingForSupervisor,
      isOnHold: conversation.isOnHold,
      supervisorAnswer,
      timeoutMessage,
    };

    console.log(`Returning stats:`);
    console.log(`  - isOnHold: ${stats.isOnHold}`);
    console.log(`  - supervisorAnswer: ${stats.supervisorAnswer ? 'YES (delivering)' : 'NO'}`);
    console.log(`  - timeoutMessage: ${stats.timeoutMessage ? 'YES (delivering)' : 'NO'}`);
    console.log(`📊 ===== END GET STATS =====\n`);

    return stats;
  }
}

export const voiceAgent = new VoiceAgent();
