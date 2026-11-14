import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}
export function auth(req: Request, res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return res.status(401).json({ error: 'Authentication required' });
  try {
    const p = jwt.verify(h.slice(7), env.JWT_ACCESS_SECRET) as { sub: string };
    req.userId = p.sub;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired access token' });
  }
}
