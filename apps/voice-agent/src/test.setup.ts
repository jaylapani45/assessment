/**
 * Test setup file
 * Configures environment and mocks for testing
 */

// Mock environment variables
process.env.OPENAI_API_KEY = 'test-openai-key';
process.env.LIVEKIT_API_KEY = 'test-livekit-key';
process.env.LIVEKIT_API_SECRET = 'test-livekit-secret';
process.env.LIVEKIT_URL = 'wss://test.livekit.cloud';
process.env.FIREBASE_PROJECT_ID = 'test-project';
process.env.FIREBASE_PRIVATE_KEY = 'test-private-key';
process.env.FIREBASE_CLIENT_EMAIL = 'test@test.com';
process.env.NODE_ENV = 'test';

// Extend timeout for integration tests
jest.setTimeout(10000);
