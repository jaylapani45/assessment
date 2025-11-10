import { collection, query, orderBy, getDocs, limit } from 'firebase/firestore';
import { KnowledgeBaseEntry, FIRESTORE_COLLECTIONS } from '@frontdesk/shared';
import { db } from './firebase';
import { authReady } from './firebase';

/**
 * Client-side service for accessing the knowledge base
 */

/**
 * Get all knowledge base entries (learned answers)
 */
export async function getKnowledgeBaseEntries(limitCount = 50): Promise<KnowledgeBaseEntry[]> {
  try {
    // Ensure the client auth state has been checked and anonymous sign-in attempted.
    // If Firestore rules require an authenticated user, this avoids permission errors
    // that occur when reads happen before sign-in completes.
    try {
      await authReady;
    } catch (e) {
      // authReady should never reject, but guard defensively – continue to attempt read.
      // eslint-disable-next-line no-console
      console.warn('authReady failed or timed out, continuing to fetch KB:', e);
    }
    // Simplified query to avoid requiring composite index
    // Just order by createdAt, then sort in memory by usageCount
    const q = query(
      collection(db, FIRESTORE_COLLECTIONS.KNOWLEDGE_BASE),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    const entries: KnowledgeBaseEntry[] = [];

    snapshot.forEach((doc) => {
      const data = doc.data();
      entries.push({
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
      });
    });

    // Sort in memory by usageCount (descending), then by createdAt (descending)
    entries.sort((a, b) => {
      if (b.usageCount !== a.usageCount) {
        return b.usageCount - a.usageCount;
      }
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    return entries;
  } catch (error) {
    console.error('Error fetching knowledge base entries (client):', error);

    // If client-side read failed (likely due to Firestore rules / auth), try server-side proxy
    try {
      // Call dashboard server API which proxies to the voice-agent admin API.
      const res = await fetch('/api/knowledge-base');
      if (!res.ok) {
        const text = await res.text();
        console.error('KB proxy failed:', res.status, text);
        throw error;
      }

      const body = await res.json();
      const entriesFromProxy = body.entries || [];

      // Map fields to KnowledgeBaseEntry[] shape (best-effort)
      const mapped: KnowledgeBaseEntry[] = entriesFromProxy.map((e: any) => ({
        id: e.id,
        question: e.question,
        answer: e.answer,
        category: e.category,
        keywords: e.keywords || [],
        sourceHelpRequestId: e.sourceHelpRequestId,
        confidence: typeof e.confidence === 'number' ? e.confidence : 0,
        usageCount: e.usageCount || 0,
        createdAt: e.createdAt ? new Date(e.createdAt._seconds ? e.createdAt._seconds * 1000 : e.createdAt) : new Date(),
        updatedAt: e.updatedAt ? new Date(e.updatedAt._seconds ? e.updatedAt._seconds * 1000 : e.updatedAt) : new Date(),
        lastUsedAt: e.lastUsedAt ? new Date(e.lastUsedAt._seconds ? e.lastUsedAt._seconds * 1000 : e.lastUsedAt) : undefined,
      }));

      // Sort similarly to the Firestore path
      mapped.sort((a, b) => {
        if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
        return b.createdAt.getTime() - a.createdAt.getTime();
      });

      return mapped;
    } catch (proxyErr) {
      console.error('Fallback proxy attempt failed:', proxyErr);
      throw error; // rethrow original client error
    }
  }
}
