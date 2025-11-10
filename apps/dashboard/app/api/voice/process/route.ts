import { NextRequest, NextResponse } from 'next/server';

/**
 * Process voice input by forwarding to the voice agent server
 * POST /api/voice/process
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sessionId, text, customerId } = body;

    if (!sessionId || !text) {
      return NextResponse.json(
        { error: 'sessionId and text are required' },
        { status: 400 }
      );
    }

    // Forward to voice agent server
    const voiceAgentUrl = process.env.VOICE_AGENT_URL || 'http://localhost:3001';
    const response = await fetch(`${voiceAgentUrl}/api/voice/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sessionId,
        text,
        customerId,
      }),
    });

    if (!response.ok) {
      throw new Error(`Voice agent returned ${response.status}`);
    }

    const data = await response.json();

    return NextResponse.json(data);
  } catch (error) {
    console.error('Error processing voice input:', error);
    return NextResponse.json(
      { error: 'Failed to process voice input' },
      { status: 500 }
    );
  }
}
