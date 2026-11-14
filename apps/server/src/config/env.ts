import 'dotenv/config';
import { z } from 'zod';
const schema=z.object({NODE_ENV:z.enum(['development','test','production']).default('development'),PORT:z.coerce.number().default(4000),CLIENT_ORIGIN:z.string().default('http://localhost:5173'),MONGODB_URI:z.string().default('mongodb://127.0.0.1:27017/connectdraw'),REDIS_URL:z.string().optional(),JWT_ACCESS_SECRET:z.string().min(16).default('dev-access-secret-change-me-123'),JWT_REFRESH_SECRET:z.string().min(16).default('dev-refresh-secret-change-me-456'),COOKIE_SECURE:z.enum(['true','false']).default('false')});
export const env=schema.parse(process.env);
