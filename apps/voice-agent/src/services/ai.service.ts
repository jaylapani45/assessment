import OpenAI from 'openai';
import {
  AIReasoningResponse,
  Priority,
  APP_CONFIG,
  createLogger,
  KnowledgeBaseEntry,
} from '@frontdesk/shared';
import { config } from '../config';
import { knowledgeBaseService } from './knowledge-base.service';

const logger = createLogger('AIService');

/**
 * Service for AI reasoning and decision-making
 * Handles question answering, confidence scoring, and escalation decisions
 */
export class AIService {
  private static instance: AIService;
  private openai: OpenAI;

  private constructor() {
    this.openai = new OpenAI({
      apiKey: config.openai.apiKey,
    });
  }

  static getInstance(): AIService {
    if (!AIService.instance) {
      AIService.instance = new AIService();
    }
    return AIService.instance;
  }

  /**
   * Process a customer question and determine how to respond
   * First checks knowledge base, then uses AI reasoning if needed
   */
  async processQuestion(
    question: string,
    conversationContext?: string
  ): Promise<AIReasoningResponse> {
    try {
      logger.debug('Processing customer question', {
        question: question.substring(0, 50),
      });

      // First, try to search the knowledge base (skip if Firebase not ready)
      let kbResults: KnowledgeBaseEntry[] = [];
      try {
        kbResults = await knowledgeBaseService.search({
          query: question,
          limit: 3,
          minConfidence: APP_CONFIG.MIN_CONFIDENCE_THRESHOLD,
        });
      } catch (kbError) {
        logger.warn('Knowledge base search failed, continuing without it', { error: (kbError as Error).message });
        // Continue without KB - will use AI reasoning instead
      }

      // If we have a high-confidence match, use it
      if (kbResults.length > 0 && kbResults[0].confidence >= APP_CONFIG.MIN_CONFIDENCE_THRESHOLD) {
        const bestMatch = kbResults[0];
        await knowledgeBaseService.recordUsage(bestMatch.id);

        logger.info('Question answered from knowledge base', {
          kbEntryId: bestMatch.id,
          confidence: bestMatch.confidence,
        });

        return {
          canAnswer: true,
          answer: bestMatch.answer,
          confidence: bestMatch.confidence,
          needsEscalation: false,
          reasoning: `Answered from knowledge base (entry: ${bestMatch.id})`,
        };
      }

      // If no KB match, use OpenAI to reason about the question
      const aiResponse = await this.reasonAboutQuestion(question, conversationContext, kbResults);
      return aiResponse;
    } catch (error) {
      logger.error('Failed to process question', error as Error);

      // Fallback: escalate on error
      return {
        canAnswer: false,
        confidence: 0,
        needsEscalation: true,
        suggestedPriority: Priority.MEDIUM,
        reasoning: 'AI service error - escalating to supervisor',
      };
    }
  }

  /**
   * Use OpenAI to reason about a question when KB doesn't have a match
   */
  private async reasonAboutQuestion(
    question: string,
    context?: string,
    kbResults?: KnowledgeBaseEntry[]
  ): Promise<AIReasoningResponse> {
    const systemPrompt = this.buildSystemPrompt(kbResults);
    const userPrompt = this.buildUserPrompt(question, context);

    try {
      const completion = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini', // Cheapest model with good performance
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2, // Lower temperature for more consistent, confident responses
        max_tokens: 500,
      });

      const response = completion.choices[0].message.content || '';

      // Parse the AI's response to determine confidence and action
      const analysis = this.parseAIResponse(response);

      logger.info('AI reasoning completed', {
        canAnswer: analysis.canAnswer,
        confidence: analysis.confidence,
        needsEscalation: analysis.needsEscalation,
      });

      return analysis;
    } catch (error) {
      logger.error('OpenAI API error', error as Error);
      throw error;
    }
  }

  /**
   * Build system prompt for AI reasoning
   */
  private buildSystemPrompt(kbResults?: KnowledgeBaseEntry[]): string {
    let prompt = `You are a helpful AI receptionist for "Bella's Beauty Salon", a full-service salon and spa.

Business Information:
- Name: Bella's Beauty Salon
- Hours: Monday-Saturday 9:00 AM - 7:00 PM, Closed Sunday
- Location: 123 Main Street, Downtown
- Phone: (555) 123-4567
- Online Booking: bella-salon.com

Services & Pricing:
- Women's Haircut: $50
- Men's Haircut: $35
- Hair Coloring: $100-$150 (depending on length)
- Highlights: $120
- Manicure: $30
- Pedicure: $40
- Gel Nails: $50
- Facial Treatment: $75
- Deep Conditioning: $35

Your role:
- Answer customer questions about services, pricing, hours, and bookings
- Handle normal greetings and small talk naturally (e.g., "Hello", "How are you", "Thank you")
- Be friendly, warm, and professional
- ONLY escalate to supervisor for SPECIFIC questions you cannot answer from the information above
- Never make up information or pricing

Guidelines for when to ANSWER directly (high confidence):
- Greetings: "Hello", "Hi", "Hey", "How are you"
- Thank you / Goodbye: "Thanks", "Bye", "See you"
- Questions about hours, location, phone, website (listed above)
- Questions about services and their prices (listed above)
- General information about what the salon offers
- Booking directions (tell them to visit bella-salon.com or call)
- General chitchat and small talk

Guidelines for when to ESCALATE (low confidence):
- Specific questions about stylist availability or personal stylist preferences
- Questions about specific products used or sold
- Detailed technical questions about hair treatments
- Special requests or customizations not in the standard price list
- Complaints or problems that need human attention
- Questions about policies, refunds, or specific business practices not mentioned above

Response style:
- Keep responses brief and conversational (1-3 sentences)
- Use a warm, helpful tone
- Be confident when you have the information
- Only escalate when truly necessary`;

    if (kbResults && kbResults.length > 0) {
      prompt += `\n\nPotentially relevant information from knowledge base:\n`;
      kbResults.forEach((entry, idx) => {
        prompt += `${idx + 1}. Q: ${entry.question}\n   A: ${entry.answer}\n`;
      });
    }

    prompt += `\n\nResponse format:
CONFIDENCE: [0-100]
CAN_ANSWER: [yes/no]
ANSWER: [your answer if yes, or "ESCALATE" if no]
PRIORITY: [low/medium/high/urgent - if escalating]
REASONING: [brief explanation of your decision]

Examples:

Customer: "Hello"
CONFIDENCE: 100
CAN_ANSWER: yes
ANSWER: Hello! Welcome to Bella's Beauty Salon. How can I help you today?
REASONING: Simple greeting, handle naturally

Customer: "What are your hours?"
CONFIDENCE: 100
CAN_ANSWER: yes
ANSWER: We're open Monday through Saturday, 9 AM to 7 PM. We're closed on Sundays.
REASONING: Hours are clearly stated in business information

Customer: "How much is a women's haircut?"
CONFIDENCE: 100
CAN_ANSWER: yes
ANSWER: A women's haircut is $50. Would you like to book an appointment?
REASONING: Price is in our service list

Customer: "Do you have my specific stylist Sarah available this Saturday?"
CONFIDENCE: 30
CAN_ANSWER: no
ANSWER: ESCALATE
PRIORITY: medium
REASONING: Need to check specific stylist schedule - supervisor has this information`;

    return prompt;
  }

  /**
   * Build user prompt with question and context
   */
  private buildUserPrompt(question: string, context?: string): string {
    let prompt = `Customer Question: ${question}`;

    if (context) {
      prompt += `\n\nConversation Context: ${context}`;
    }

    return prompt;
  }

  /**
   * Parse AI's structured response into AIReasoningResponse
   */
  private parseAIResponse(response: string): AIReasoningResponse {
    // Extract structured information from AI response
    const confidenceMatch = response.match(/CONFIDENCE:\s*(\d+)/i);
    const canAnswerMatch = response.match(/CAN_ANSWER:\s*(yes|no)/i);
    const answerMatch = response.match(/ANSWER:\s*(.+?)(?=PRIORITY:|REASONING:|$)/is);
    const priorityMatch = response.match(/PRIORITY:\s*(low|medium|high|urgent)/i);
    const reasoningMatch = response.match(/REASONING:\s*(.+)/is);

    const confidence = confidenceMatch ? parseInt(confidenceMatch[1], 10) / 100 : 0.5;
    const canAnswer = canAnswerMatch ? canAnswerMatch[1].toLowerCase() === 'yes' : false;
    const answer = answerMatch ? answerMatch[1].trim() : undefined;
    const priority = priorityMatch
      ? (priorityMatch[1].toLowerCase() as Priority)
      : Priority.MEDIUM;
    const reasoning = reasoningMatch ? reasoningMatch[1].trim() : 'AI reasoning completed';

    const needsEscalation = !canAnswer || confidence < APP_CONFIG.MIN_CONFIDENCE_THRESHOLD;

    return {
      canAnswer: canAnswer && !needsEscalation,
      answer: needsEscalation ? undefined : answer,
      confidence,
      needsEscalation,
      suggestedPriority: needsEscalation ? priority : undefined,
      reasoning,
    };
  }

  /**
   * Generate a friendly escalation message for the customer
   */
  generateEscalationMessage(priority: Priority): string {
    const messages = {
      [Priority.LOW]: "That's a great question! Let me check with my supervisor to get you the most accurate information. I'll get back to you shortly.",
      [Priority.MEDIUM]:
        "I want to make sure I give you the right answer. Let me quickly connect with my supervisor for clarification. One moment please.",
      [Priority.HIGH]:
        "I understand this is important. Let me escalate this to my supervisor right away to ensure you get the help you need.",
      [Priority.URGENT]:
        "I'm escalating this to a supervisor immediately to ensure you get urgent assistance. Please hold on.",
    };

    return messages[priority] || messages[Priority.MEDIUM];
  }
}

export const aiService = AIService.getInstance();
