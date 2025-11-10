import fs from 'fs';
import path from 'path';
import admin from 'firebase-admin';

// Initialize Admin SDK once per server runtime
function initAdminIfNeeded() {
  if (admin.apps.length) return;

  const svcPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (!svcPath) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_PATH is not set in server environment');
  }

  const resolved = path.resolve(process.cwd(), svcPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Service account JSON not found at ${resolved}`);
  }

  const raw = fs.readFileSync(resolved, 'utf8');
  const json = JSON.parse(raw);

  admin.initializeApp({
    credential: admin.credential.cert(json as admin.ServiceAccount),
    projectId: json.project_id,
  });
}

export async function GET() {
  try {
    initAdminIfNeeded();

    const db = admin.firestore();

    const q = db
      .collection('helpRequests')
      .where('status', 'in', ['PENDING', 'IN_PROGRESS'])
      .limit(200); // fetch more and sort in-memory to avoid requiring a composite index

    const snap = await q.get();
    const results = snap.docs
      .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        question: data.question,
        context: data.context,
        status: data.status,
        priority: data.priority,
        customerId: data.customerId,
        sessionId: data.sessionId,
        answer: data.answer,
        answeredBy: data.answeredBy,
        // convert Firestore Timestamps to ISO strings for JSON
        createdAt: data.createdAt ? (data.createdAt as { toDate: () => Date }).toDate().toISOString() : null,
        updatedAt: data.updatedAt ? (data.updatedAt as { toDate: () => Date }).toDate().toISOString() : null,
        answeredAt: data.answeredAt ? (data.answeredAt as { toDate: () => Date }).toDate().toISOString() : null,
      };
    })
      // sort in-memory by createdAt desc (server-side sort avoids needing a composite index)
      .sort((a, b) => {
        const at = a.createdAt ? Date.parse(a.createdAt) : 0;
        const bt = b.createdAt ? Date.parse(b.createdAt) : 0;
        return bt - at;
      })
      // limit to the top 50 after sorting
      .slice(0, 50);

    return new Response(JSON.stringify(results), { status: 200 });
  } catch (err) {
    console.error('API /api/help-requests error', err);
    return new Response(JSON.stringify({ error: (err as Error).message }), { status: 500 });
  }
}
