import { voiceAgent } from '../voice-agent';
import { aiService } from '../../services/ai.service';
import { helpRequestService } from '../../services/help-request.service';
import { Priority, HelpRequestStatus } from '@frontdesk/shared';

// Mock the services
jest.mock('../../services/ai.service');
jest.mock('../../services/help-request.service');
jest.mock('../../services/knowledge-base.service');

describe('VoiceAgent', () => {
  const mockSessionId = 'test-session-123';
  const mockCustomerId = 'customer-456';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('processCustomerInput', () => {
    it('should answer directly when AI has high confidence', async () => {
      const mockQuestion = 'What are your office hours?';
      const mockAnswer = 'Our office hours are 9 AM to 5 PM, Monday through Friday.';

      (aiService.processQuestion as jest.Mock).mockResolvedValue({
        canAnswer: true,
        answer: mockAnswer,
        confidence: 0.9,
        needsEscalation: false,
        reasoning: 'Found in knowledge base',
      });

      const response = await voiceAgent.processCustomerInput(
        mockSessionId,
        mockQuestion,
        mockCustomerId
      );

      expect(response).toBe(mockAnswer);
      expect(aiService.processQuestion).toHaveBeenCalledWith(mockQuestion, expect.any(String));
    });

    it('should escalate to supervisor when confidence is low', async () => {
      const mockQuestion = 'Can I get a refund for my booking?';
      const mockHelpRequest = {
        id: 'help-123',
        question: mockQuestion,
        sessionId: mockSessionId,
        status: HelpRequestStatus.PENDING,
        priority: Priority.MEDIUM,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (aiService.processQuestion as jest.Mock).mockResolvedValue({
        canAnswer: false,
        confidence: 0.4,
        needsEscalation: true,
        suggestedPriority: Priority.MEDIUM,
        reasoning: 'Needs human judgment',
      });

      (helpRequestService.createHelpRequest as jest.Mock).mockResolvedValue(mockHelpRequest);
      (aiService.generateEscalationMessage as jest.Mock).mockReturnValue(
        'Let me connect you with a supervisor who can help with that.'
      );

      const response = await voiceAgent.processCustomerInput(
        mockSessionId,
        mockQuestion,
        mockCustomerId
      );

      expect(response).toContain('supervisor');
      expect(helpRequestService.createHelpRequest).toHaveBeenCalledWith({
        question: mockQuestion,
        context: expect.any(String),
        priority: Priority.MEDIUM,
        customerId: mockCustomerId,
        sessionId: mockSessionId,
      });
    });

    it('should maintain conversation history', async () => {
      const mockQuestion1 = 'What is your address?';
      const mockQuestion2 = 'Are you open on weekends?';

      (aiService.processQuestion as jest.Mock).mockResolvedValue({
        canAnswer: true,
        answer: 'Test answer',
        confidence: 0.9,
        needsEscalation: false,
        reasoning: 'Test',
      });

      await voiceAgent.processCustomerInput(mockSessionId, mockQuestion1);
      await voiceAgent.processCustomerInput(mockSessionId, mockQuestion2);

      const stats = voiceAgent.getConversationStats(mockSessionId);
      expect(stats?.messageCount).toBeGreaterThan(0);
    });

    it('should handle errors gracefully', async () => {
      (aiService.processQuestion as jest.Mock).mockRejectedValue(new Error('AI service error'));

      const response = await voiceAgent.processCustomerInput(mockSessionId, 'Test question');

      expect(response).toContain('technical difficulties');
    });
  });

  describe('endConversation', () => {
    it('should clean up conversation state', async () => {
      (aiService.processQuestion as jest.Mock).mockResolvedValue({
        canAnswer: true,
        answer: 'Test',
        confidence: 0.9,
        needsEscalation: false,
        reasoning: 'Test',
      });

      await voiceAgent.processCustomerInput(mockSessionId, 'Test question');
      await voiceAgent.endConversation(mockSessionId);

      const stats = voiceAgent.getConversationStats(mockSessionId);
      expect(stats).toBeNull();
    });
  });
});
