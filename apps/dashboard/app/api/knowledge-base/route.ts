import { NextResponse } from 'next/server';

const VOICE_AGENT_URL = process.env.VOICE_AGENT_URL || 'http://localhost:3001';

export async function GET() {
  try {
    // Proxy to voice-agent API which uses the Admin SDK to read the KB
    const res = await fetch(`${VOICE_AGENT_URL}/api/knowledge-base`);

    if (!res.ok) {
      const text = await res.text();
      return NextResponse.json({ success: false, error: `Voice-agent error: ${res.status} ${text}` }, { status: 502 });
    }

    const body = await res.json();

    // Normalize response: return entries array if present
    const entries = body.entries || body.data || [];

    return NextResponse.json({ success: true, count: entries.length, entries });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || String(error) }, { status: 500 });
  }
}
