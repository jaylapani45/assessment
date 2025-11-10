import admin from 'firebase-admin';
import {
  HelpRequest,
  HelpRequestStatus,
  Priority,
  CreateHelpRequestInput,
  UpdateHelpRequestInput,
  FIRESTORE_COLLECTIONS,
  createLogger,
  sanitizeInput,
} from '@frontdesk/shared';
import { firebaseService } from './firebase.service';

const logger = createLogger('HelpRequestService');

/**
 * Service for managing help requests that need supervisor attention
 * Handles escalation workflow and status tracking
 */
export class HelpRequestService {
  private static instance: HelpRequestService;

  private constructor() {}

  static getInstance(): HelpRequestService {
    if (!HelpRequestService.instance) {
      HelpRequestService.instance = new HelpRequestService();
    }
    return HelpRequestService.instance;
  }

  /**
   * Create a new help request for supervisor attention
   */
  async createHelpRequest(input: CreateHelpRequestInput): Promise<HelpRequest> {
    const db = firebaseService.getDb();
    const collection = db.collection(FIRESTORE_COLLECTIONS.HELP_REQUESTS);

    const now = new Date();
    const helpRequest: Omit<HelpRequest, 'id'> = {
      question: sanitizeInput(input.question),
      context: input.context ? sanitizeInput(input.context) : undefined,
      status: HelpRequestStatus.PENDING,
      priority: input.priority || Priority.MEDIUM,
      customerId: input.customerId,
      sessionId: input.sessionId,
      createdAt: now,
      updatedAt: now,
    };

    try {
      const docRef = await collection.add({
        ...helpRequest,
        createdAt: admin.firestore.Timestamp.fromDate(helpRequest.createdAt),
        updatedAt: admin.firestore.Timestamp.fromDate(helpRequest.updatedAt),
      });

      logger.info('Help request created', {
        id: docRef.id,
        priority: helpRequest.priority,
        question: helpRequest.question.substring(0, 50),
      });

      // Simulate sending text message to supervisor
      console.log('\n========================================');
      console.log('📱 SIMULATED TEXT TO SUPERVISOR');
      console.log('========================================');
      console.log(`To: Supervisor`);
      console.log(`Priority: ${helpRequest.priority.toUpperCase()}`);
      console.log(`Message: "Hey, I need help answering: ${helpRequest.question}"`);
      console.log(`Session: ${helpRequest.sessionId}`);
      console.log('========================================\n');

      return {
        ...helpRequest,
        id: docRef.id,
      };
    } catch (error) {
      logger.error('Failed to create help request', error as Error, {
        sessionId: input.sessionId,
      });
      throw error;
    }
  }

  /**
   * Update an existing help request (e.g., when supervisor provides answer)
   */
  async updateHelpRequest(input: UpdateHelpRequestInput): Promise<HelpRequest> {
    const db = firebaseService.getDb();
    const docRef = db.collection(FIRESTORE_COLLECTIONS.HELP_REQUESTS).doc(input.id);

    try {
      const doc = await docRef.get();
      if (!doc.exists) {
        throw new Error(`Help request ${input.id} not found`);
      }

      const updates: any = {
        updatedAt: admin.firestore.Timestamp.now(),
      };

      if (input.answer) {
        updates.answer = sanitizeInput(input.answer);
        updates.answeredAt = admin.firestore.Timestamp.now();
      }

      if (input.status) {
        updates.status = input.status;
      }

      if (input.answeredBy) {
        updates.answeredBy = input.answeredBy;
      }

      await docRef.update(updates);

      const updatedDoc = await docRef.get();
      const data = updatedDoc.data()!;

      logger.info('Help request updated', {
        id: input.id,
        status: updates.status,
        hasAnswer: !!input.answer,
      });

      return {
        id: updatedDoc.id,
        question: data.question,
        context: data.context,
        status: data.status,
        priority: data.priority,
        customerId: data.customerId,
        sessionId: data.sessionId,
        answer: data.answer,
        answeredBy: data.answeredBy,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
        answeredAt: data.answeredAt?.toDate(),
      };
    } catch (error) {
      logger.error('Failed to update help request', error as Error, { id: input.id });
      throw error;
    }
  }

  /**
   * Get a help request by ID
   */
  async getHelpRequest(id: string): Promise<HelpRequest | null> {
    const db = firebaseService.getDb();
    const docRef = db.collection(FIRESTORE_COLLECTIONS.HELP_REQUESTS).doc(id);

    try {
      const doc = await docRef.get();
      if (!doc.exists) {
        return null;
      }

      const data = doc.data()!;
      return {
        id: doc.id,
        question: data.question,
        context: data.context,
        status: data.status,
        priority: data.priority,
        customerId: data.customerId,
        sessionId: data.sessionId,
        answer: data.answer,
        answeredBy: data.answeredBy,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
        answeredAt: data.answeredAt?.toDate(),
      };
    } catch (error) {
      logger.error('Failed to get help request', error as Error, { id });
      throw error;
    }
  }

  /**
   * Get pending help requests for supervisor dashboard
   */
  async getPendingRequests(limit = 50): Promise<HelpRequest[]> {
    const db = firebaseService.getDb();
    const collection = db.collection(FIRESTORE_COLLECTIONS.HELP_REQUESTS);

    try {
      const snapshot = await collection
        .where('status', 'in', [HelpRequestStatus.PENDING, HelpRequestStatus.IN_PROGRESS])
        .orderBy('priority', 'desc')
        .orderBy('createdAt', 'asc')
        .limit(limit)
        .get();

      const requests: HelpRequest[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        requests.push({
          id: doc.id,
          question: data.question,
          context: data.context,
          status: data.status,
          priority: data.priority,
          customerId: data.customerId,
          sessionId: data.sessionId,
          answer: data.answer,
          answeredBy: data.answeredBy,
          createdAt: data.createdAt?.toDate() || new Date(),
          updatedAt: data.updatedAt?.toDate() || new Date(),
          answeredAt: data.answeredAt?.toDate(),
        });
      });

      logger.debug('Retrieved pending help requests', { count: requests.length });
      return requests;
    } catch (error) {
      logger.error('Failed to get pending help requests', error as Error);
      throw error;
    }
  }

  /**
   * Listen to help request updates in real-time
   * Used to notify the voice agent when a supervisor provides an answer
   */
  watchHelpRequest(id: string, callback: (helpRequest: HelpRequest) => void): () => void {
    const db = firebaseService.getDb();
    const docRef = db.collection(FIRESTORE_COLLECTIONS.HELP_REQUESTS).doc(id);

    const unsubscribe = docRef.onSnapshot((snapshot) => {
      if (snapshot.exists) {
        const data = snapshot.data()!;
        const helpRequest: HelpRequest = {
          id: snapshot.id,
          question: data.question,
          context: data.context,
          status: data.status,
          priority: data.priority,
          customerId: data.customerId,
          sessionId: data.sessionId,
          answer: data.answer,
          answeredBy: data.answeredBy,
          createdAt: data.createdAt?.toDate() || new Date(),
          updatedAt: data.updatedAt?.toDate() || new Date(),
          answeredAt: data.answeredAt?.toDate(),
        };
        callback(helpRequest);
      }
    });

    return unsubscribe;
  }

  /**
   * Handle timeout for stale help requests
   * Marks requests older than the timeout threshold as unresolved
   * @param timeoutMinutes - Number of minutes before a request is considered stale (default: 30)
   * @returns Number of requests marked as unresolved
   */
  async handleTimeouts(timeoutMinutes = 30): Promise<number> {
    const db = firebaseService.getDb();
    const collection = db.collection(FIRESTORE_COLLECTIONS.HELP_REQUESTS);

    try {
      const thresholdDate = new Date(Date.now() - timeoutMinutes * 60 * 1000);

      // Find stale pending or in-progress requests
      const snapshot = await collection
        .where('status', 'in', [HelpRequestStatus.PENDING, HelpRequestStatus.IN_PROGRESS])
        .where('createdAt', '<', admin.firestore.Timestamp.fromDate(thresholdDate))
        .get();

      let count = 0;
      const batch = db.batch();

      snapshot.forEach((doc) => {
        batch.update(doc.ref, {
          status: HelpRequestStatus.RESOLVED,
          updatedAt: admin.firestore.Timestamp.now(),
          resolvedReason: 'timeout',
        });
        count++;
      });

      if (count > 0) {
        await batch.commit();
        logger.info('Marked stale help requests as resolved', {
          count,
          timeoutMinutes,
        });
      }

      return count;
    } catch (error) {
      logger.error('Failed to handle help request timeouts', error as Error);
      throw error;
    }
  }

  /**
   * Get resolved help requests (answered or timed out)
   */
  async getResolvedRequests(limit = 50): Promise<HelpRequest[]> {
    const db = firebaseService.getDb();
    const collection = db.collection(FIRESTORE_COLLECTIONS.HELP_REQUESTS);

    try {
      const snapshot = await collection
        .where('status', '==', HelpRequestStatus.RESOLVED)
        .orderBy('updatedAt', 'desc')
        .limit(limit)
        .get();

      const requests: HelpRequest[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        requests.push({
          id: doc.id,
          question: data.question,
          context: data.context,
          status: data.status,
          priority: data.priority,
          customerId: data.customerId,
          sessionId: data.sessionId,
          answer: data.answer,
          answeredBy: data.answeredBy,
          createdAt: data.createdAt?.toDate() || new Date(),
          updatedAt: data.updatedAt?.toDate() || new Date(),
          answeredAt: data.answeredAt?.toDate(),
        });
      });

      logger.debug('Retrieved resolved help requests', { count: requests.length });
      return requests;
    } catch (error) {
      logger.error('Failed to get resolved help requests', error as Error);
      throw error;
    }
  }

  /**
   * Get answered help requests for history view
   */
  async getAnsweredRequests(limit = 50): Promise<HelpRequest[]> {
    const db = firebaseService.getDb();
    const collection = db.collection(FIRESTORE_COLLECTIONS.HELP_REQUESTS);

    try {
      const snapshot = await collection
        .where('status', '==', HelpRequestStatus.ANSWERED)
        .orderBy('answeredAt', 'desc')
        .limit(limit)
        .get();

      const requests: HelpRequest[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        requests.push({
          id: doc.id,
          question: data.question,
          context: data.context,
          status: data.status,
          priority: data.priority,
          customerId: data.customerId,
          sessionId: data.sessionId,
          answer: data.answer,
          answeredBy: data.answeredBy,
          createdAt: data.createdAt?.toDate() || new Date(),
          updatedAt: data.updatedAt?.toDate() || new Date(),
          answeredAt: data.answeredAt?.toDate(),
        });
      });

      logger.debug('Retrieved answered help requests', { count: requests.length });
      return requests;
    } catch (error) {
      logger.error('Failed to get answered help requests', error as Error);
      throw error;
    }
  }
}

export const helpRequestService = HelpRequestService.getInstance();
