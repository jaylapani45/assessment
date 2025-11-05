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
  UpdateHelpRequestInput,
  FIRESTORE_COLLECTIONS,
} from '@frontdesk/shared';
import { db } from './firebase';

/**
 * Client-side service for managing help requests from the dashboard
 */

/**
 * Subscribe to pending help requests in real-time
 */
export function subscribeToPendingHelpRequests(
  callback: (requests: HelpRequest[]) => void
): () => void {
  const q = query(
    collection(db, FIRESTORE_COLLECTIONS.HELP_REQUESTS),
    where('status', 'in', [HelpRequestStatus.PENDING, HelpRequestStatus.IN_PROGRESS]),
    orderBy('createdAt', 'desc'),
    limit(50)
  );

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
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
      callback(requests);
    },
    (error) => {
      console.error('Error subscribing to help requests:', error);
    }
  );

  return unsubscribe;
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
