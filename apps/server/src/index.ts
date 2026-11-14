import express from 'express';
import http from 'node:http';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { api } from './routes/api.js';
import { attachSockets } from './sockets/index.js';
const app = express();
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(
  '/api',
  rateLimit({ windowMs: 60_000, limit: 180, standardHeaders: true, legacyHeaders: false }),
);
app.use('/api', api);
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err?.name === 'ZodError')
    return res.status(400).json({ error: 'Validation failed', details: err.issues });
  if (err?.code === 11000)
    return res.status(409).json({ error: 'Account or resource already exists' });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});
const server = http.createServer(app);
app.set('io', attachSockets(server));
await mongoose.connect(env.MONGODB_URI);
server.listen(env.PORT, () => console.log(`ConnectDraw API listening on ${env.PORT}`));
