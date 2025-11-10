import OpenAI from 'openai';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * Synthesize text to speech using OpenAI TTS and return base64-encoded audio (mp3)
 * Returns null if synthesis fails or API key not configured
 */
export async function synthesizeTextToBase64(text: string): Promise<string | null> {
  try {
    if (!process.env.OPENAI_API_KEY) {
      console.log('OPENAI_API_KEY not set, using browser TTS fallback');
      return null;
    }

    // Use OpenAI's audio.speech.create endpoint (SDK method) to synthesize audio
    // Using tts-1 model which is the cheapest and fastest TTS model
    // Using 'onyx' voice - deep male voice for consistency
    const res = await openai.audio.speech.create({
      model: 'tts-1', // Cheapest OpenAI TTS model
      voice: 'onyx', // Male voice for consistency (deep and clear)
      input: text,
    });

    // The SDK returns a response with body as a stream/Blob. Read as ArrayBuffer
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Convert to base64 for transport
    const base64 = buffer.toString('base64');
    return base64;
  } catch (err: any) {
    // Silently fallback to browser TTS on any error (quota, network, etc.)
    console.log('TTS synthesis failed, using browser TTS fallback:', err?.message || 'unknown error');
    return null;
  }
}
