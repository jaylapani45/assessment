import dotenv from 'dotenv';
import { z } from 'zod';

// Load environment variables
dotenv.config();

/**
 * Configuration schema for validation
 */
const ConfigSchema = z.object({
  // OpenAI Configuration
  openai: z.object({
    apiKey: z.string().min(1, 'OpenAI API key is required'),
  }),

  // LiveKit Configuration
  livekit: z.object({
    apiKey: z.string().min(1, 'LiveKit API key is required'),
    apiSecret: z.string().min(1, 'LiveKit API secret is required'),
    url: z.string().url('LiveKit URL must be a valid URL'),
  }),

  // Firebase Configuration
  firebase: z.object({
    projectId: z.string().min(1, 'Firebase project ID is required'),
    privateKey: z.string().min(1, 'Firebase private key is required'),
    clientEmail: z.string().email('Firebase client email must be valid'),
  }),

  // Application Configuration
  app: z.object({
    nodeEnv: z.enum(['development', 'production', 'test']).default('development'),
    port: z.number().default(3001),
  }),
});

/**
 * Type-safe configuration object
 */
export type Config = z.infer<typeof ConfigSchema>;

/**
 * Load and validate configuration from environment variables
 */
function loadConfig(): Config {
  const config = {
    openai: {
      apiKey: process.env.OPENAI_API_KEY || '',
    },
    livekit: {
      apiKey: process.env.LIVEKIT_API_KEY || '',
      apiSecret: process.env.LIVEKIT_API_SECRET || '',
      url: process.env.LIVEKIT_URL || '',
    },
    firebase: {
      projectId: process.env.FIREBASE_PROJECT_ID || '',
      privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
    },
    app: {
      nodeEnv: (process.env.NODE_ENV as 'development' | 'production' | 'test') || 'development',
      port: parseInt(process.env.VOICE_AGENT_PORT || '3001', 10),
    },
  };

  try {
    return ConfigSchema.parse(config);
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error('Configuration validation failed:');
      error.errors.forEach((err) => {
        console.error(`  - ${err.path.join('.')}: ${err.message}`);
      });
    }
    throw new Error('Invalid configuration. Please check your environment variables.');
  }
}

/**
 * Global configuration instance
 */
export const config = loadConfig();
