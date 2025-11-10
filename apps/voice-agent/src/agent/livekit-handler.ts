import { AccessToken } from 'livekit-server-sdk';
import { createLogger } from '@frontdesk/shared';
import { config } from '../config';
import { voiceAgent } from './voice-agent';

const logger = createLogger('LiveKitHandler');

/**
 * Handler for LiveKit voice connections and room management
 * Bridges LiveKit voice infrastructure with our Voice Agent logic
 */
export class LiveKitHandler {
  /**
   * Generate an access token for a participant to join a LiveKit room
   * @param roomName - Name of the LiveKit room
   * @param participantName - Name/ID of the participant
   * @returns JWT access token for LiveKit
   */
  async generateAccessToken(roomName: string, participantName: string): Promise<string> {
    try {
      const token = new AccessToken(config.livekit.apiKey, config.livekit.apiSecret, {
        identity: participantName,
      });

      token.addGrant({
        roomJoin: true,
        room: roomName,
        canPublish: true,
        canSubscribe: true,
      });

      const jwt = await token.toJwt();

      logger.info('Generated LiveKit access token', {
        roomName,
        participantName,
      });

      return jwt;
    } catch (error) {
      logger.error('Failed to generate access token', error as Error, {
        roomName,
        participantName,
      });
      throw error;
    }
  }

  /**
   * Handle incoming transcribed audio from a participant
   * This would be called by LiveKit's speech-to-text integration
   */
  async handleTranscription(
    roomName: string,
    participantId: string,
    transcribedText: string
  ): Promise<string> {
    try {
      logger.debug('Received transcription', {
        roomName,
        participantId,
        textLength: transcribedText.length,
      });

      // Use room name as session ID for simplicity
      const sessionId = roomName;

      // Process through voice agent
      const response = await voiceAgent.processCustomerInput(
        sessionId,
        transcribedText,
        participantId
      );

      logger.debug('Generated response', {
        roomName,
        responseLength: response.length,
      });

      return response;
    } catch (error) {
      logger.error('Error handling transcription', error as Error, {
        roomName,
        participantId,
      });
      return "I apologize, but I'm having trouble processing that. Could you please repeat?";
    }
  }

  /**
   * Handle participant joining a room
   */
  async onParticipantConnected(roomName: string, participantId: string): Promise<void> {
    logger.info('Participant connected', {
      roomName,
      participantId,
    });

    // Initialize greeting could be sent here
    // In a full implementation, you would send a text-to-speech greeting
  }

  /**
   * Handle participant leaving a room
   */
  async onParticipantDisconnected(roomName: string, participantId: string): Promise<void> {
    logger.info('Participant disconnected', {
      roomName,
      participantId,
    });

    // Clean up conversation
    const sessionId = roomName;
    await voiceAgent.endConversation(sessionId);
  }

  /**
   * Create a new room for a voice conversation
   */
  async createRoom(customerId?: string): Promise<{ roomName: string; token: string }> {
    try {
      // Generate unique room name
      const timestamp = Date.now();
      const roomName = `support-${customerId || 'guest'}-${timestamp}`;

      // Generate participant name
      const participantName = customerId || `guest-${timestamp}`;

      // Generate access token
      const token = await this.generateAccessToken(roomName, participantName);

      logger.info('Created LiveKit room', {
        roomName,
        customerId,
      });

      return {
        roomName,
        token,
      };
    } catch (error) {
      logger.error('Failed to create room', error as Error, { customerId });
      throw error;
    }
  }

  /**
   * Get connection URL for LiveKit
   */
  getConnectionUrl(): string {
    return config.livekit.url;
  }
}

export const liveKitHandler = new LiveKitHandler();
