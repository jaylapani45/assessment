import { aiService } from '../ai.service';
import { knowledgeBaseService } from '../knowledge-base.service';
import { Priority, APP_CONFIG } from '@frontdesk/shared';
import OpenAI from 'openai';

// Mock dependencies
jest.mock('../knowledge-base.service');
jest.mock('openai');

describe('AIService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('processQuestion', () => {
    it('should return answer from knowledge base when high confidence match exists', async () => {
      const mockQuestion = 'What are your hours?';
      const mockKBEntry = {
        id: 'kb-123',
        question: mockQuestion,
        answer: '9 AM to 5 PM',
        keywords: ['hours', 'time'],
        confidence: 0.9,
        usageCount: 5,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (knowledgeBaseService.search as jest.Mock).mockResolvedValue([mockKBEntry]);
      (knowledgeBaseService.recordUsage as jest.Mock).mockResolvedValue(undefined);

      const result = await aiService.processQuestion(mockQuestion);

      expect(result.canAnswer).toBe(true);
      expect(result.answer).toBe(mockKBEntry.answer);
      expect(result.confidence).toBe(mockKBEntry.confidence);
      expect(result.needsEscalation).toBe(false);
      expect(knowledgeBaseService.recordUsage).toHaveBeenCalledWith(mockKBEntry.id);
    });

    it('should escalate when no KB match and AI has low confidence', async () => {
      (knowledgeBaseService.search as jest.Mock).mockResolvedValue([]);

      const mockOpenAIResponse = {
        choices: [
          {
            message: {
              content: `CONFIDENCE: 40
CAN_ANSWER: no
ANSWER: ESCALATE
PRIORITY: medium
REASONING: This requires specific policy knowledge`,
            },
          },
        ],
      };

      (OpenAI.prototype.chat.completions.create as jest.Mock).mockResolvedValue(
        mockOpenAIResponse
      );

      const result = await aiService.processQuestion('Can I get a refund?');

      expect(result.canAnswer).toBe(false);
      expect(result.needsEscalation).toBe(true);
      expect(result.suggestedPriority).toBe(Priority.MEDIUM);
    });

    it('should handle AI service errors gracefully', async () => {
      (knowledgeBaseService.search as jest.Mock).mockResolvedValue([]);
      (OpenAI.prototype.chat.completions.create as jest.Mock).mockRejectedValue(
        new Error('OpenAI API error')
      );

      const result = await aiService.processQuestion('Test question');

      expect(result.canAnswer).toBe(false);
      expect(result.needsEscalation).toBe(true);
      expect(result.reasoning).toContain('error');
    });
  });

  describe('generateEscalationMessage', () => {
    it('should generate appropriate message for each priority', () => {
      const lowMessage = aiService.generateEscalationMessage(Priority.LOW);
      const highMessage = aiService.generateEscalationMessage(Priority.HIGH);
      const urgentMessage = aiService.generateEscalationMessage(Priority.URGENT);

      expect(lowMessage).toContain('supervisor');
      expect(highMessage).toContain('important');
      expect(urgentMessage).toContain('urgent');
    });
  });
});
