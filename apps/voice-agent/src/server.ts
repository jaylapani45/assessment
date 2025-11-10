/**
 * Voice Agent Server - TypeScript Implementation
 * Handles real-time voice interactions using LiveKit, Deepgram, and OpenAI
 */

import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import { createLogger } from '@frontdesk/shared';
import { config } from './config';
import { firebaseService } from './services/firebase.service';
import { liveKitHandler } from './agent/livekit-handler';
import { voiceAgent } from './agent/voice-agent';
import { synthesizeTextToBase64 } from './services/tts.service';

const logger = createLogger('VoiceAgentServer');

const app = express();
const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer });

// Middleware
app.use(cors());
app.use(express.json());

/**
 * Health check endpoint
 */
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'voice-agent-server',
    timestamp: new Date().toISOString(),
  });
});

/**
 * Create a new LiveKit room for voice conversation
 * POST /api/room/create
 */
app.post('/api/room/create', async (req, res) => {
  try {
    const { customerId } = req.body;

    logger.info('Creating LiveKit room', { customerId });

    const { roomName, token } = await liveKitHandler.createRoom(customerId);

    res.json({
      success: true,
      roomName,
      token,
      livekitUrl: liveKitHandler.getConnectionUrl(),
      message: 'Room created successfully',
    });
  } catch (error) {
    logger.error('Failed to create room', error as Error);
    res.status(500).json({
      success: false,
      error: 'Failed to create room',
    });
  }
});

/**
 * Process voice input (text from STT)
 * POST /api/voice/process
 */
app.post('/api/voice/process', async (req, res) => {
  try {
    const { sessionId, text, customerId } = req.body;

    if (!sessionId || !text) {
      return res.status(400).json({
        success: false,
        error: 'sessionId and text are required',
      });
    }

    logger.info('Processing voice input', { sessionId, text });

    const response = await voiceAgent.processCustomerInput(
      sessionId,
      text,
      customerId
    );

    // Try to generate TTS audio (optional - will fallback to browser TTS if fails)
    let audioBase64: string | null = null;
    try {
      audioBase64 = await synthesizeTextToBase64(response);
      if (audioBase64) {
        logger.debug('Generated TTS audio', {
          responseLength: response.length,
          audioSize: audioBase64.length
        });
      } else {
        logger.info('TTS not available, client will use browser fallback');
      }
    } catch (ttsError) {
      logger.warn('TTS generation failed, client will use browser fallback', { error: (ttsError as Error).message });
      // Not critical - client will use browser TTS
    }

    return res.json({
      success: true,
      response,
      audioBase64,
      sessionId,
    });
  } catch (error) {
    logger.error('Failed to process voice input', error as Error);
    return res.status(500).json({
      success: false,
      error: 'Failed to process voice input',
    });
  }
});

/**
 * Get conversation transcript and status
 * GET /api/conversation/:sessionId
 */
app.get('/api/conversation/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const stats = voiceAgent.getConversationStats(sessionId);

    if (!stats) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found',
      });
    }

    // Generate TTS if there's a supervisor answer or timeout message
    let audioBase64: string | null = null;
    const textToSpeak = stats.supervisorAnswer || stats.timeoutMessage;

    if (textToSpeak) {
      try {
        audioBase64 = await synthesizeTextToBase64(textToSpeak);
        if (audioBase64) {
          logger.debug('Generated TTS for status response', {
            textLength: textToSpeak.length,
            audioSize: audioBase64.length,
          });
        }
      } catch (ttsError) {
        logger.warn('TTS generation failed for status response', { error: (ttsError as Error).message });
        // Continue without TTS - client will use browser fallback
      }
    }

    return res.json({
      success: true,
      ...stats,
      audioBase64,
    });
  } catch (error) {
    logger.error('Failed to get conversation stats', error as Error);
    return res.status(500).json({
      success: false,
      error: 'Failed to get conversation stats',
    });
  }
});

/**
 * WebSocket connection for real-time voice processing
 */
wss.on('connection', (ws, req) => {
  const sessionId = new URL(req.url!, `http://${req.headers.host}`).searchParams.get('sessionId') || `session-${Date.now()}`;

  logger.info('WebSocket client connected', { sessionId });

  ws.on('message', async (data) => {
    try {
      const message = JSON.parse(data.toString());

      switch (message.type) {
        case 'transcription':
          // Received transcribed text from client
          const response = await voiceAgent.processCustomerInput(
            sessionId,
            message.text,
            message.customerId
          );

          // Send response back to client
          ws.send(JSON.stringify({
            type: 'response',
            text: response,
            sessionId,
          }));
          break;

        case 'ping':
          ws.send(JSON.stringify({ type: 'pong' }));
          break;

        default:
          logger.warn('Unknown message type', { type: message.type });
      }
    } catch (error) {
      logger.error('Error processing WebSocket message', error as Error);
      ws.send(JSON.stringify({
        type: 'error',
        error: 'Failed to process message',
      }));
    }
  });

  ws.on('close', () => {
    logger.info('WebSocket client disconnected', { sessionId });
    voiceAgent.endConversation(sessionId);
  });

  ws.on('error', (error) => {
    logger.error('WebSocket error', error);
  });
});

/**
 * Initialize services and start server
 */
async function start() {
  try {
    logger.info('Starting Voice Agent Server', {
      env: config.app.nodeEnv,
      port: config.app.port,
    });

    // Initialize Firebase
    await firebaseService.initialize();

    const PORT = config.app.port || 3001;

    httpServer.listen(PORT, () => {
      logger.info('Voice Agent Server started', {
        port: PORT,
        livekitUrl: config.livekit.url,
      });

      console.log('\n╔════════════════════════════════════════════════╗');
      console.log('║   Voice Agent Server - TypeScript Edition     ║');
      console.log('╚════════════════════════════════════════════════╝\n');
      console.log(`🚀 HTTP Server:    http://localhost:${PORT}`);
      console.log(`🔌 WebSocket:      ws://localhost:${PORT}`);
      console.log(`📡 LiveKit URL:    ${config.livekit.url}`);
      console.log('\n📝 API Endpoints:');
      console.log(`   POST /api/room/create       - Create voice room`);
      console.log(`   POST /api/voice/process     - Process voice input`);
      console.log(`   GET  /api/conversation/:id  - Get conversation stats`);
      console.log(`   GET  /health                - Health check`);
      console.log('\n✅ Server is ready!\n');
    });

    // Graceful shutdown
    process.on('SIGTERM', async () => {
      logger.info('SIGTERM received, shutting down gracefully');
      await firebaseService.shutdown();
      httpServer.close(() => {
        logger.info('Server closed');
        process.exit(0);
      });
    });

    process.on('SIGINT', async () => {
      logger.info('SIGINT received, shutting down gracefully');
      await firebaseService.shutdown();
      httpServer.close(() => {
        logger.info('Server closed');
        process.exit(0);
      });
    });

  } catch (error) {
    logger.error('Failed to start server', error as Error);
    process.exit(1);
  }
}

// Start the server
if (require.main === module) {
  start();
}

export { app, start };
