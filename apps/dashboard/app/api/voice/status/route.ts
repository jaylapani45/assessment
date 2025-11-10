import { NextRequest, NextResponse } from 'next/server';

/**
 * API endpoint to check voice call status
 * Returns hold status, supervisor answers, and timeout messages
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');

    if (!sessionId) {
      return NextResponse.json(
        { error: 'sessionId is required' },
        { status: 400 }
      );
    }

    // Call the voice agent server to get conversation status
    const voiceAgentUrl = process.env.VOICE_AGENT_URL || 'http://localhost:3001';
    const response = await fetch(
      `${voiceAgentUrl}/api/conversation/${sessionId}`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      // Session not found or error
      return NextResponse.json({
        isOnHold: false,
        supervisorAnswer: null,
        timeoutMessage: null,
        audioBase64: null,
      });
    }

    const data = await response.json();

    return NextResponse.json({
      isOnHold: data.isOnHold || false,
      supervisorAnswer: data.supervisorAnswer || null,
      timeoutMessage: data.timeoutMessage || null,
      audioBase64: data.audioBase64 || null,
    });
  } catch (error) {
    console.error('Error fetching voice status:', error);
    return NextResponse.json({
      isOnHold: false,
      supervisorAnswer: null,
      timeoutMessage: null,
      audioBase64: null,
    });
  }
}
