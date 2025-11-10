const OpenAI = require('openai');
let openai = null;
try {
  openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
} catch (e) {
  // ignore - we'll try alternate TTS providers if OpenAI isn't available
}

// Optional lightweight fallback: google-tts-api (no API key required)
// We'll attempt OpenAI TTS first; if it fails (quota/disabled), fall back to google-tts-api
let googleTTS;
try {
  googleTTS = require('google-tts-api');
} catch (e) {
  // not installed — fallback won't be available
}

async function synthesizeTextToBase64(text) {
  // Try OpenAI TTS if configured
  if (openai && process.env.OPENAI_API_KEY) {
    try {
      const res = await openai.audio.speech.create({
        model: 'gpt-4o-mini-tts',
        voice: 'alloy',
        input: text,
      });

      const arrayBuffer = await res.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const base64 = buffer.toString('base64');
      console.log('tts.service: OpenAI TTS success');
      return base64;
    } catch (err) {
      console.warn('tts.service: OpenAI TTS failed:', err?.message || err);
      // fall through to alternative providers
    }
  } else {
    console.warn('tts.service: OpenAI not configured or missing API key');
  }

  // Fallback: google-tts-api (no API key required). Returns base64-encoded mp3.
  if (googleTTS) {
    try {
      console.log('tts.service: attempting google-tts-api fallback');
      const base64 = await googleTTS.getAudioBase64(text, {
        lang: 'en',
        slow: false,
        host: 'https://translate.google.com',
      });
      console.log('tts.service: google-tts-api success');
      return base64;
    } catch (err) {
      console.error('tts.service: google-tts-api failed:', err?.message || err);
      return null;
    }
  }

  // No available TTS provider
  return null;
}

module.exports = { synthesizeTextToBase64 };
