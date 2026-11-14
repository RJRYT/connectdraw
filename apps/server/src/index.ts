import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
if (env.NODE_ENV === 'production') {
  const clientDist = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../client/dist',
  );
  const indexFile = path.join(clientDist, 'index.html');
  if (!existsSync(indexFile)) throw new Error(`Production client build not found at ${clientDist}`);

  app.use(
    express.static(clientDist, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(`${path.sep}manifest.webmanifest`))
          res.setHeader('Content-Type', 'application/manifest+json');
        if (
          filePath === indexFile ||
          filePath.endsWith(`${path.sep}service-worker.js`) ||
          filePath.endsWith(`${path.sep}manifest.webmanifest`)
        ) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }),
  );
  app.get('*', (req, res, next) => {
    if (
      req.path === '/api' ||
      req.path.startsWith('/api/') ||
      req.path === '/socket.io' ||
      req.path.startsWith('/socket.io/') ||
      path.extname(req.path)
    )
      return next();
    res.sendFile(indexFile);
  });
}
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
server.listen(env.PORT, () => console.log(`ConnectDraw server listening on ${env.PORT}`));
