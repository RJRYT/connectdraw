import dotenv from 'dotenv';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

// npm workspace scripts run from apps/server, while Docker Compose injects env_file
// values directly. Support both the repository-root .env and normal cwd .env.
const envCandidates = [
  process.env.ENV_FILE,
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
].filter((candidate): candidate is string => Boolean(candidate));
const envFile = envCandidates.find((candidate) => existsSync(candidate));
if (envFile) dotenv.config({ path: envFile });

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/connectdraw'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-change-me-123'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-change-me-456'),
  COOKIE_SECURE: z.enum(['true', 'false']).default('false'),
});

export const env = schema.parse(process.env);
