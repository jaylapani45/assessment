import admin from 'firebase-admin';
import { createLogger } from '@frontdesk/shared';
import { config } from '../config';

const logger = createLogger('FirebaseService');

/**
 * Service for managing Firebase/Firestore connections and operations
 */
class FirebaseService {
  private static instance: FirebaseService;
  private db: admin.firestore.Firestore | null = null;
  private initialized = false;

  private constructor() {}

  /**
   * Get singleton instance of FirebaseService
   */
  static getInstance(): FirebaseService {
    if (!FirebaseService.instance) {
      FirebaseService.instance = new FirebaseService();
    }
    return FirebaseService.instance;
  }

  /**
   * Initialize Firebase Admin SDK with service account credentials
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      logger.warn('Firebase already initialized');
      return;
    }

    try {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: config.firebase.projectId,
          privateKey: config.firebase.privateKey,
          clientEmail: config.firebase.clientEmail,
        }),
      });

      this.db = admin.firestore();

      // Configure Firestore settings
      this.db.settings({
        ignoreUndefinedProperties: true,
      });

      this.initialized = true;
      logger.info('Firebase initialized successfully', {
        projectId: config.firebase.projectId,
      });
    } catch (error) {
      logger.error('Failed to initialize Firebase', error as Error);
      throw error;
    }
  }

  /**
   * Get Firestore database instance
   */
  getDb(): admin.firestore.Firestore {
    if (!this.db) {
      throw new Error('Firebase not initialized. Call initialize() first.');
    }
    return this.db;
  }

  /**
   * Check if Firebase is initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Gracefully shutdown Firebase connection
   */
  async shutdown(): Promise<void> {
    if (this.initialized) {
      await admin.app().delete();
      this.initialized = false;
      this.db = null;
      logger.info('Firebase shutdown completed');
    }
  }
}

export const firebaseService = FirebaseService.getInstance();
