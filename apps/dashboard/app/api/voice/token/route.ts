import { NextRequest, NextResponse } from 'next/server';
import { AccessToken } from 'livekit-server-sdk';

// This route will try to create a LiveKit room via the local voice-agent API (if running)
// so the voice-agent can join the room and participate. If the voice-agent URL is not
// configured or the request fails, we fall back to generating a token locally.

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const roomName = searchParams.get('roomName') || `customer-${Date.now()}`;
    const participantName = searchParams.get('participantName') || 'Customer';

    // If a voice-agent API server is running (recommended), prefer it so the agent
    // automatically joins the room and can handle transcriptions/responses.
    const voiceAgentUrl = process.env.VOICE_AGENT_URL || `http://localhost:${process.env.VOICE_AGENT_PORT || 3001}`;

    if (voiceAgentUrl) {
      try {
        const res = await fetch(`${voiceAgentUrl.replace(/\/$/, '')}/api/room/create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customerId: roomName }),
        });

        if (res.ok) {
          const data = await res.json();
          // Expecting { success, roomName, token, livekitUrl }
          if (data && data.token) {
            return NextResponse.json({ token: data.token, roomName: data.roomName || roomName, url: data.livekitUrl || process.env.LIVEKIT_URL });
          }
        }

        console.warn('voice-agent room creation failed, falling back to local token generation');
      } catch (err) {
        const msg = (err as any)?.message || String(err);
        console.warn('Could not contact voice-agent at', voiceAgentUrl, msg);
        // fall through to local generation
      }
    }

    // Fallback: generate token locally using LIVEKIT credentials
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;

    if (!apiKey || !apiSecret) {
      const hint = `Set LIVEKIT_API_KEY and LIVEKIT_API_SECRET in your dashboard environment, or start the voice-agent API at ${voiceAgentUrl} so it can create the room.`;
      console.error('LiveKit credentials not configured. ' + hint);
      return NextResponse.json(
        { error: 'LiveKit credentials not configured', hint },
        { status: 500 }
      );
    }

    const at = new AccessToken(apiKey, apiSecret, {
      identity: participantName,
      ttl: '10m',
    });

    // Grant permissions
    at.addGrant({
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canPublishData: true,
      canSubscribe: true,
    });

    const token = await at.toJwt();

    return NextResponse.json({
      token,
      roomName,
      url: process.env.LIVEKIT_URL,
    });
  } catch (error) {
    console.error('Error generating token:', error);
    return NextResponse.json(
      { error: 'Failed to generate access token' },
      { status: 500 }
    );
  }
}
