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
    jest.useFakeTimers();
    jest.setSystemTime(new Date(0));
  });

  afterEach(() => {
    jest.useRealTimers();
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

      // First initialize conversation (returns greeting)
      const sessionId = mockSessionId + '-direct';
      await voiceAgent.processCustomerInput(sessionId, '__INIT__', mockCustomerId);

      const response = await voiceAgent.processCustomerInput(
        sessionId,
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
      // Default watch mock just returns unsubscribe noop for this test
      (helpRequestService.watchHelpRequest as jest.Mock).mockImplementation((_id: string, _cb: any) => {
        return () => {};
      });
      (aiService.generateEscalationMessage as jest.Mock).mockReturnValue(
        'Let me connect you with a supervisor who can help with that.'
      );

      // Initialize conversation
      const sessionId = mockSessionId + '-escalate';
      await voiceAgent.processCustomerInput(sessionId, '__INIT__', mockCustomerId);

      const response = await voiceAgent.processCustomerInput(
        sessionId,
        mockQuestion,
        mockCustomerId
      );

      expect(response).toContain('supervisor');
      expect(helpRequestService.createHelpRequest).toHaveBeenCalledWith({
        question: mockQuestion,
        context: expect.any(String),
        priority: Priority.MEDIUM,
        customerId: mockCustomerId,
        sessionId,
      });

      // Immediately after escalation, user should be on hold
  const statsImmediately = voiceAgent.getConversationStats(sessionId);
      expect(statsImmediately?.isOnHold).toBe(true);

      // Before min-hold, polling should keep user on hold
      jest.advanceTimersByTime(1000);
      jest.setSystemTime(new Date(1000));
      const statsBeforeMinHold = voiceAgent.getConversationStats(sessionId);
      expect(statsBeforeMinHold?.isOnHold).toBe(true);
    });

    it('should deliver supervisor answer only after minimum hold duration', async () => {
      const mockQuestion = 'Need complex pricing override';
      const mockHelpRequest = {
        id: 'help-456',
        question: mockQuestion,
        sessionId: mockSessionId,
        status: HelpRequestStatus.PENDING,
        priority: Priority.HIGH,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (aiService.processQuestion as jest.Mock).mockResolvedValue({
        canAnswer: false,
        confidence: 0.3,
        needsEscalation: true,
        suggestedPriority: Priority.HIGH,
        reasoning: 'Policy exception requires supervisor',
      });

      (helpRequestService.createHelpRequest as jest.Mock).mockResolvedValue(mockHelpRequest);

      let watcherCallback: any;
      (helpRequestService.watchHelpRequest as jest.Mock).mockImplementation((_id: string, cb: any) => {
        watcherCallback = cb;
        return () => {};
      });

      const sessionId = mockSessionId + '-deliver';
      await voiceAgent.processCustomerInput(sessionId, '__INIT__', mockCustomerId);
      await voiceAgent.processCustomerInput(sessionId, mockQuestion, mockCustomerId);

      // Immediately simulate supervisor answering VERY fast (before min hold window)
      watcherCallback({
        id: mockHelpRequest.id,
        question: mockQuestion,
        status: HelpRequestStatus.ANSWERED,
        answer: 'Approved with a 10% courtesy discount.',
        answeredBy: 'supervisor-1',
      });

      // 1 second in: still on hold, answer not yet delivered
      jest.advanceTimersByTime(1000);
      jest.setSystemTime(new Date(1000));
      const statsEarly = voiceAgent.getConversationStats(sessionId);
      expect(statsEarly?.isOnHold).toBe(true);
      expect(statsEarly?.supervisorAnswer).toBeUndefined();

      // Advance to just before min hold (total 2999ms)
      jest.advanceTimersByTime(1999);
      jest.setSystemTime(new Date(2999));
      const statsJustBefore = voiceAgent.getConversationStats(sessionId);
      expect(statsJustBefore?.isOnHold).toBe(true);
      expect(statsJustBefore?.supervisorAnswer).toBeUndefined();

      // Cross the 3s threshold
      jest.advanceTimersByTime(1);
      jest.setSystemTime(new Date(3000));
      const statsAfter = voiceAgent.getConversationStats(sessionId);
      expect(statsAfter?.isOnHold).toBe(false);
      expect(statsAfter?.supervisorAnswer).toContain('Thank you for holding');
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
      // Reject the next AI processing call (the one after init)
      (aiService.processQuestion as jest.Mock).mockRejectedValueOnce(new Error('AI service error'));

      // Initialize conversation first so we bypass greeting
      const sessionId = mockSessionId + '-error';
      await voiceAgent.processCustomerInput(sessionId, '__INIT__');
      const response = await voiceAgent.processCustomerInput(sessionId, 'Test question');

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
