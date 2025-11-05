/**
 * Main entry point for the Voice Agent application
 * Initializes services and starts the agent
 */

import { createLogger } from '@frontdesk/shared';
import { config } from './config';
import { firebaseService } from './services/firebase.service';
import { liveKitHandler } from './agent/livekit-handler';

const logger = createLogger('VoiceAgentApp');

/**
 * Initialize all services
 */
async function initialize(): Promise<void> {
  try {
    logger.info('Initializing Voice Agent application', {
      env: config.app.nodeEnv,
      port: config.app.port,
    });

    // Initialize Firebase
    await firebaseService.initialize();

    logger.info('All services initialized successfully');
  } catch (error) {
    logger.error('Failed to initialize services', error as Error);
    throw error;
  }
}

/**
 * Graceful shutdown handler
 */
async function shutdown(signal: string): Promise<void> {
  logger.info('Received shutdown signal', { signal });

  try {
    await firebaseService.shutdown();
    logger.info('Graceful shutdown completed');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown', error as Error);
    process.exit(1);
  }
}

/**
 * Main application entry point
 */
async function main(): Promise<void> {
  try {
    // Initialize services
    await initialize();

    // Set up graceful shutdown
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    // Demo: Create a test room
    const { roomName, token } = await liveKitHandler.createRoom('demo-customer');

    logger.info('Voice Agent is ready', {
      roomName,
      livekitUrl: liveKitHandler.getConnectionUrl(),
      message: 'Connect using the provided token',
    });

    // In a production system, you would:
    // 1. Set up HTTP/WebSocket server to handle room creation requests
    // 2. Integrate with LiveKit's server SDK for real-time voice handling
    // 3. Set up webhooks for LiveKit events (participant join/leave, transcriptions)
    // 4. Implement text-to-speech for agent responses

    console.log('\n===========================================');
    console.log('Voice Agent Ready');
    console.log('===========================================');
    console.log(`LiveKit URL: ${liveKitHandler.getConnectionUrl()}`);
    console.log(`Demo Room: ${roomName}`);
    console.log(`Access Token: ${token}`);
    console.log('===========================================\n');
  } catch (error) {
    logger.error('Failed to start Voice Agent', error as Error);
    process.exit(1);
  }
}

// Start the application
if (require.main === module) {
  main().catch((error) => {
    logger.error('Unhandled error in main', error as Error);
    process.exit(1);
  });
}

export { main, initialize, shutdown };
