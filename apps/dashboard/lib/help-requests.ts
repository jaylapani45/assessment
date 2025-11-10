import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
  Timestamp,
  getDocs,
  limit,
} from 'firebase/firestore';
import {
  HelpRequest,
  HelpRequestStatus,
  Priority,
  FIRESTORE_COLLECTIONS,
} from '@frontdesk/shared';
import { db, authReady } from './firebase';

/**
 * Client-side service for managing help requests from the dashboard
 */

/**
 * Subscribe to pending help requests in real-time
 */
export function subscribeToPendingHelpRequests(
  callback: (requests: HelpRequest[]) => void
): () => void {
  // Try real-time listener first. If permission errors occur, fall back to polling
  const q = query(
    collection(db, FIRESTORE_COLLECTIONS.HELP_REQUESTS),
    where('status', 'in', [HelpRequestStatus.PENDING, HelpRequestStatus.IN_PROGRESS]),
    orderBy('createdAt', 'desc'),
    limit(50)
  );

  let pollingInterval: number | null = null;

  const handleSnapshot = (snapshot: { forEach: (callback: (doc: { id: string; data: () => Record<string, unknown> }) => void) => void }) => {
    const requests: HelpRequest[] = [];
    snapshot.forEach((doc: { id: string; data: () => Record<string, unknown> }) => {
      const data = doc.data() as Record<string, unknown>;
      requests.push({
        id: doc.id,
        question: data.question as string,
        context: data.context as string | undefined,
        status: data.status as HelpRequestStatus,
        priority: data.priority as Priority,
        customerId: data.customerId as string | undefined,
        sessionId: data.sessionId as string,
        answer: data.answer as string | undefined,
        answeredBy: data.answeredBy as string | undefined,
        createdAt: (data.createdAt as { toDate: () => Date })?.toDate() || new Date(),
        updatedAt: (data.updatedAt as { toDate: () => Date })?.toDate() || new Date(),
        answeredAt: (data.answeredAt as { toDate: () => Date } | undefined)?.toDate(),
      });
    });
    callback(requests);
  };

  const handleError = (error: Error | { code?: string }) => {
    console.error('Error subscribing to help requests (realtime):', error);

    // If permissions error, fall back to server polling API
    const isPermissionError =
      error && (('code' in error && error.code === 'permission-denied') || String(error).toLowerCase().includes('permission'));

    if (isPermissionError) {
      // start polling /api/help-requests every 5s
      const fetchAndEmit = async () => {
        try {
          const res = await fetch('/api/help-requests');
          if (!res.ok) {
            console.error('Polling API failed', await res.text());
            return;
          }
          const data = await res.json() as Record<string, unknown>[];
          const requests: HelpRequest[] = (data || []).map((r: Record<string, unknown>): HelpRequest => ({
            ...r,
            createdAt: r.createdAt ? new Date(r.createdAt as string) : new Date(),
            updatedAt: r.updatedAt ? new Date(r.updatedAt as string) : new Date(),
            answeredAt: r.answeredAt ? new Date(r.answeredAt as string) : undefined,
          } as HelpRequest));
          callback(requests);
        } catch (err) {
          console.error('Error polling help-requests API', err);
        }
      };

      // Run immediately then every 5 seconds
      fetchAndEmit();
      pollingInterval = window.setInterval(fetchAndEmit, 5000);
    }
  };

  // We want to ensure auth has been initialized (and anonymous sign-in attempted)
  // before attaching the realtime listener. authReady is a promise exported by
  // the firebase initialization module which resolves once auth state is known.

  let unsubscribeFn: (() => void) | null = null;

  (async () => {
    try {
      await authReady;
      // attach listener
      unsubscribeFn = onSnapshot(q, handleSnapshot, handleError);
    } catch (err) {
      // if anything goes wrong, fallback logic in handleError will run when we
      // attempt to attach the listener (or we can directly start polling here).
      console.error('Failed to attach realtime listener after authReady', err);
      // start polling immediately as a fallback
      handleError(err as Error);
    }
  })();

  return () => {
    // clean up realtime listener
    try {
      if (unsubscribeFn) unsubscribeFn();
    } catch (e) {
      // ignore
    }
    // stop polling if active
    if (pollingInterval) {
      clearInterval(pollingInterval);
      pollingInterval = null;
    }
  };
}

/**
 * Get answered help requests (for review/learning)
 */
export async function getAnsweredHelpRequests(limitCount = 20): Promise<HelpRequest[]> {
  const q = query(
    collection(db, FIRESTORE_COLLECTIONS.HELP_REQUESTS),
    where('status', '==', HelpRequestStatus.ANSWERED),
    orderBy('answeredAt', 'desc'),
    limit(limitCount)
  );

  const snapshot = await getDocs(q);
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

  return requests;
}

/**
 * Get historical help requests (answered and resolved)
 */
export async function getHistoricalRequests(limitCount = 50): Promise<HelpRequest[]> {
  try {
    // Try to get both answered and resolved requests
    const answeredQuery = query(
      collection(db, FIRESTORE_COLLECTIONS.HELP_REQUESTS),
      where('status', '==', HelpRequestStatus.ANSWERED),
      orderBy('updatedAt', 'desc'),
      limit(limitCount)
    );

    const resolvedQuery = query(
      collection(db, FIRESTORE_COLLECTIONS.HELP_REQUESTS),
      where('status', '==', HelpRequestStatus.RESOLVED),
      orderBy('updatedAt', 'desc'),
      limit(limitCount)
    );

    const [answeredSnapshot, resolvedSnapshot] = await Promise.all([
      getDocs(answeredQuery),
      getDocs(resolvedQuery),
    ]);

    const requests: HelpRequest[] = [];

    answeredSnapshot.forEach((doc) => {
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

    resolvedSnapshot.forEach((doc) => {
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

    // Sort by updatedAt descending
    requests.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

    return requests.slice(0, limitCount);
  } catch (error) {
    console.error('Error fetching historical requests:', error);
    throw error;
  }
}

/**
 * Answer a help request
 */
export async function answerHelpRequest(
  requestId: string,
  answer: string,
  answeredBy: string
): Promise<void> {
  const docRef = doc(db, FIRESTORE_COLLECTIONS.HELP_REQUESTS, requestId);

  await updateDoc(docRef, {
    answer,
    answeredBy,
    status: HelpRequestStatus.ANSWERED,
    answeredAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
}

/**
 * Update help request status
 */
export async function updateHelpRequestStatus(
  requestId: string,
  status: HelpRequestStatus
): Promise<void> {
  const docRef = doc(db, FIRESTORE_COLLECTIONS.HELP_REQUESTS, requestId);

  await updateDoc(docRef, {
    status,
    updatedAt: Timestamp.now(),
  });
}
