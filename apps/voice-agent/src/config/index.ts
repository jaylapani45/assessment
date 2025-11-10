import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';

// Load environment variables (from cwd .env or explicit path in scripts)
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
    firebase: ((): { projectId: string; privateKey: string; clientEmail: string } => {
      // Resolve Firebase credentials from several sources:
      // 1. FIREBASE_PRIVATE_KEY_B64 (base64-encoded PEM)
      // 2. FIREBASE_PRIVATE_KEY with escaped \n sequences
      // 3. FIREBASE_SERVICE_ACCOUNT_PATH pointing to a JSON service account file
      // 4. fallback: try to locate a service account JSON at the repository root

      const envProjectId = process.env.FIREBASE_PROJECT_ID || '';
      const envClientEmail = process.env.FIREBASE_CLIENT_EMAIL || '';

      // 1) Base64-encoded private key
      if (process.env.FIREBASE_PRIVATE_KEY_B64) {
        const decoded = Buffer.from(process.env.FIREBASE_PRIVATE_KEY_B64, 'base64').toString('utf8');
        return {
          projectId: envProjectId,
          privateKey: decoded,
          clientEmail: envClientEmail,
        };
      }

      // 2) Escaped private key in env (contains literal \n sequences)
      if (process.env.FIREBASE_PRIVATE_KEY) {
        const pk = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
        if (pk && pk.includes('BEGIN PRIVATE KEY')) {
          return {
            projectId: envProjectId,
            privateKey: pk,
            clientEmail: envClientEmail,
          };
        }
      }

      // 3) Service account JSON path provided via env
      const svcPathEnv = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
      const candidates: string[] = [];
      if (svcPathEnv) candidates.push(path.resolve(svcPathEnv));

      // 4) Common fallback: service account file at repo root (relative from this file)
      const fallback = path.resolve(__dirname, '../../../../assessment-8fe46-firebase-adminsdk-fbsvc-633c6a28db.json');
      candidates.push(fallback);

      // Try candidates
      for (const p of candidates) {
        try {
          if (fs.existsSync(p)) {
            const raw = fs.readFileSync(p, 'utf8');
            const json = JSON.parse(raw);
            if (json && json.private_key) {
              return {
                projectId: json.project_id || envProjectId,
                privateKey: json.private_key as string,
                clientEmail: json.client_email || envClientEmail,
              };
            }
          }
        } catch (err) {
          // ignore and try next candidate
        }
      }

      // Nothing found — return env placeholders (validation will fail later)
      return {
        projectId: envProjectId,
        privateKey: '',
        clientEmail: envClientEmail,
      };
    })(),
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
