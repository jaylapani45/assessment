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
}

/**
 * Voice AI Agent that handles customer interactions
 * Integrates with LiveKit for voice, AI for reasoning, and Firebase for persistence
 */
export class VoiceAgent {
  private conversations = new Map<string, ConversationState>();
  private helpRequestWatchers = new Map<string, () => void>();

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

      // Add to conversation history
      conversation.conversationHistory.push(`Customer: ${transcribedText}`);

      // Build context from recent conversation
      const context = this.buildConversationContext(conversation);

      // If waiting for supervisor response, inform customer
      if (conversation.isWaitingForSupervisor) {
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
   * Handle case where we're waiting for supervisor response
   */
  private handleWaitingState(conversation: ConversationState): string {
    const waitMessages = [
      "I'm still waiting to hear back from my supervisor. They should respond very soon.",
      "My supervisor is reviewing your question. Thank you for your patience.",
      "I've escalated this to someone who can help. They'll provide an answer shortly.",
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

      // Set up watcher for when supervisor answers
      this.watchForSupervisorResponse(conversation.sessionId, helpRequest.id);

      // Generate friendly escalation message
      const escalationMessage = aiService.generateEscalationMessage(priority);
      conversation.conversationHistory.push(`Agent: ${escalationMessage}`);

      logger.info('Question escalated to supervisor', {
        sessionId: conversation.sessionId,
        helpRequestId: helpRequest.id,
        priority,
      });

      return escalationMessage;
    } catch (error) {
      logger.error('Failed to escalate to supervisor', error as Error, {
        sessionId: conversation.sessionId,
      });
      return "I apologize for the inconvenience. Let me try to help you in another way.";
    }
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

    // Set up new watcher
    const unsubscribe = helpRequestService.watchHelpRequest(helpRequestId, async (helpRequest) => {
      if (helpRequest.status === HelpRequestStatus.ANSWERED && helpRequest.answer) {
        const conversation = this.conversations.get(sessionId);
        if (conversation) {
          // Supervisor has answered - learn from it
          await this.learnFromSupervisorAnswer(helpRequest.question, helpRequest.answer);

          // Update conversation state
          conversation.isWaitingForSupervisor = false;
          conversation.pendingHelpRequestId = undefined;

          logger.info('Supervisor response received', {
            sessionId,
            helpRequestId,
          });

          // Note: In a real implementation, you would notify the customer
          // through the LiveKit connection that an answer is ready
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
      await knowledgeBaseService.addEntry(question, answer);

      logger.info('Learned from supervisor answer', {
        questionLength: question.length,
      });
    } catch (error) {
      logger.error('Failed to learn from supervisor answer', error as Error);
      // Non-critical error - don't throw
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
      };
      this.conversations.set(sessionId, conversation);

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
      });
    }
  }

  /**
   * Get conversation statistics
   */
  getConversationStats(sessionId: string): {
    messageCount: number;
    isWaitingForSupervisor: boolean;
  } | null {
    const conversation = this.conversations.get(sessionId);
    if (!conversation) {
      return null;
    }

    return {
      messageCount: conversation.conversationHistory.length,
      isWaitingForSupervisor: conversation.isWaitingForSupervisor,
    };
  }
}

export const voiceAgent = new VoiceAgent();
