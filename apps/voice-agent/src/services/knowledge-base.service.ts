import admin from 'firebase-admin';
import {
  KnowledgeBaseEntry,
  SearchKnowledgeBaseInput,
  FIRESTORE_COLLECTIONS,
  APP_CONFIG,
  createLogger,
} from '@frontdesk/shared';
import { firebaseService } from './firebase.service';

const logger = createLogger('KnowledgeBaseService');

/**
 * Service for managing the AI's knowledge base
 * Handles storage, retrieval, and learning from resolved help requests
 */
export class KnowledgeBaseService {
  private static instance: KnowledgeBaseService;

  private constructor() {}

  static getInstance(): KnowledgeBaseService {
    if (!KnowledgeBaseService.instance) {
      KnowledgeBaseService.instance = new KnowledgeBaseService();
    }
    return KnowledgeBaseService.instance;
  }

  /**
   * Search the knowledge base for relevant answers
   * Uses simple keyword matching - in production, this would use vector embeddings
   */
  async search(input: SearchKnowledgeBaseInput): Promise<KnowledgeBaseEntry[]> {
    const db = firebaseService.getDb();
    const collection = db.collection(FIRESTORE_COLLECTIONS.KNOWLEDGE_BASE);

    try {
      logger.debug('Searching knowledge base', { query: input.query });

      const queryLower = input.query.toLowerCase();
      const keywords = this.extractKeywords(queryLower);

      // Fetch all KB entries (in production, use vector search or better indexing)
      const snapshot = await collection
        .where('confidence', '>=', input.minConfidence || APP_CONFIG.MIN_CONFIDENCE_THRESHOLD)
        .orderBy('confidence', 'desc')
        .orderBy('usageCount', 'desc')
        .limit(input.limit || 5)
        .get();

      const entries: KnowledgeBaseEntry[] = [];

      snapshot.forEach((doc) => {
        const data = doc.data();
        const entry: KnowledgeBaseEntry = {
          id: doc.id,
          question: data.question,
          answer: data.answer,
          category: data.category,
          keywords: data.keywords || [],
          sourceHelpRequestId: data.sourceHelpRequestId,
          confidence: data.confidence,
          usageCount: data.usageCount || 0,
          createdAt: data.createdAt?.toDate() || new Date(),
          updatedAt: data.updatedAt?.toDate() || new Date(),
          lastUsedAt: data.lastUsedAt?.toDate(),
        };

        // Simple keyword matching score
        const matchScore = this.calculateMatchScore(keywords, entry.keywords);
        if (matchScore > 0) {
          entries.push(entry);
        }
      });

      // Sort by match score and confidence
      entries.sort((a, b) => {
        const scoreA = this.calculateMatchScore(keywords, a.keywords) * a.confidence;
        const scoreB = this.calculateMatchScore(keywords, b.keywords) * b.confidence;
        return scoreB - scoreA;
      });

      logger.info('Knowledge base search completed', {
        query: input.query,
        resultsCount: entries.length,
      });

      return entries.slice(0, input.limit || 5);
    } catch (error) {
      logger.error('Failed to search knowledge base', error as Error, { query: input.query });
      throw error;
    }
  }

  /**
   * Add a new entry to the knowledge base
   * Typically called after a supervisor answers a help request
   */
  async addEntry(
    question: string,
    answer: string,
    sourceHelpRequestId?: string,
    category?: string
  ): Promise<KnowledgeBaseEntry> {
    const db = firebaseService.getDb();
    const collection = db.collection(FIRESTORE_COLLECTIONS.KNOWLEDGE_BASE);

    const keywords = this.extractKeywords(question.toLowerCase());
    const now = new Date();

    const entry: Omit<KnowledgeBaseEntry, 'id'> = {
      question,
      answer,
      category,
      keywords,
      sourceHelpRequestId,
      confidence: 0.85, // Initial confidence - could be adjusted based on supervisor feedback
      usageCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    try {
      const docRef = await collection.add({
        ...entry,
        createdAt: admin.firestore.Timestamp.fromDate(entry.createdAt),
        updatedAt: admin.firestore.Timestamp.fromDate(entry.updatedAt),
      });

      logger.info('Knowledge base entry created', {
        id: docRef.id,
        question: question.substring(0, 50),
      });

      return {
        ...entry,
        id: docRef.id,
      };
    } catch (error) {
      logger.error('Failed to add knowledge base entry', error as Error);
      throw error;
    }
  }

  /**
   * Update usage statistics when an entry is used
   */
  async recordUsage(entryId: string): Promise<void> {
    const db = firebaseService.getDb();
    const docRef = db.collection(FIRESTORE_COLLECTIONS.KNOWLEDGE_BASE).doc(entryId);

    try {
      await docRef.update({
        usageCount: admin.firestore.FieldValue.increment(1),
        lastUsedAt: admin.firestore.Timestamp.now(),
      });

      logger.debug('Knowledge base usage recorded', { entryId });
    } catch (error) {
      logger.error('Failed to record KB usage', error as Error, { entryId });
      // Don't throw - this is a non-critical operation
    }
  }

  /**
   * Extract keywords from a question for matching
   * Simple implementation - production would use NLP/embeddings
   */
  private extractKeywords(text: string): string[] {
    // Remove common stop words and punctuation
    const stopWords = new Set([
      'a',
      'an',
      'the',
      'is',
      'are',
      'was',
      'were',
      'be',
      'been',
      'being',
      'have',
      'has',
      'had',
      'do',
      'does',
      'did',
      'will',
      'would',
      'could',
      'should',
      'may',
      'might',
      'can',
      'what',
      'when',
      'where',
      'who',
      'how',
      'why',
      'i',
      'you',
      'we',
      'they',
      'my',
      'your',
      'our',
      'their',
    ]);

    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter((word) => word.length > 2 && !stopWords.has(word))
      .slice(0, 10); // Limit to top 10 keywords
  }

  /**
   * Calculate match score between two sets of keywords
   */
  private calculateMatchScore(queryKeywords: string[], entryKeywords: string[]): number {
    if (queryKeywords.length === 0) return 0;

    const matches = queryKeywords.filter((keyword) =>
      entryKeywords.some((ek) => ek.includes(keyword) || keyword.includes(ek))
    );

    return matches.length / queryKeywords.length;
  }
}

export const knowledgeBaseService = KnowledgeBaseService.getInstance();
