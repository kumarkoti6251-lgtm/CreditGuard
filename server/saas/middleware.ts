import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getAllowedCorsOrigins, RATE_LIMIT_PER_MIN } from '../config.ts';
import { authenticateApiKey, type TenantRecord } from './tenantStore.ts';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      tenant?: TenantRecord;
    }
  }
}

export function sendApiError(res: Response, status: number, error: string, detail: string): void {
  res.status(status).json({ error, detail });
}

/**
 * Assigns an X-Request-ID header to every response and emits one structured JSON
 * log line per request to stdout. Never logs raw X-API-Key, Authorization, or
 * plaintext borrower_name.
 */
export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-request-id')?.trim();
  const requestId =
    incomingId && incomingId.length > 0 && incomingId.length <= 128 && /^[a-zA-Z0-9._-]+$/.test(incomingId)
      ? incomingId
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-ID', requestId);

  const startedAt = Date.now();
  res.on('finish', () => {
    // Suppress noisy static/Vite HMR asset requests from structured API logs in dev
    if (req.path.startsWith('/@') || req.path.startsWith('/node_modules') || req.path.startsWith('/src/')) {
      return;
    }
    const logRecord = {
      timestamp: new Date().toISOString(),
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      request_id: requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration_ms: Date.now() - startedAt,
      tenant_id: req.tenant?.id ?? null,
    };
    if (process.env.CREDITGUARD_SILENT_LOGS !== '1') {
      process.stdout.write(`${JSON.stringify(logRecord)}\n`);
    }
  });

  next();
}

/**
 * Strict CORS middleware restricted to the configured frontend origin(s) — never '*'.
 */
export function corsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const origin = req.header('origin');
  const allowedOrigins = getAllowedCorsOrigins();

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key, X-Request-ID');
    res.setHeader('Access-Control-Expose-Headers', 'X-Request-ID, Retry-After');
  }

  if (req.method === 'OPTIONS') {
    if (origin && !allowedOrigins.includes(origin)) {
      sendApiError(res, 403, 'cors_forbidden', 'Origin is not allowed by CreditGuard CORS policy.');
      return;
    }
    res.status(204).end();
    return;
  }

  next();
}

// Single-process in-memory sliding window rate limiter keyed by hashed API key (never raw key)
interface RateBucket {
  timestamps: number[];
}

export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, RateBucket>();
  private readonly maxPerWindow: number;
  private readonly windowMs: number;

  constructor(maxPerMinute = RATE_LIMIT_PER_MIN, windowMs = 60_000) {
    this.maxPerWindow = maxPerMinute;
    this.windowMs = windowMs;
  }

  check(keyHash: string, now = Date.now()): { allowed: boolean; retryAfterSec: number; remaining: number } {
    const cutoff = now - this.windowMs;
    const bucket = this.buckets.get(keyHash) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= this.maxPerWindow) {
      const oldest = bucket.timestamps[0];
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - now);
      this.buckets.set(keyHash, bucket);
      return {
        allowed: false,
        retryAfterSec: Math.ceil(retryAfterMs / 1000),
        remaining: 0,
      };
    }

    bucket.timestamps.push(now);
    this.buckets.set(keyHash, bucket);
    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, this.maxPerWindow - bucket.timestamps.length),
    };
  }

  reset(): void {
    this.buckets.clear();
  }
}

export const defaultRateLimiter = new InMemoryRateLimiter(RATE_LIMIT_PER_MIN);

export function createApiKeyAuthMiddleware(rateLimiter = defaultRateLimiter) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const rawKey = req.header('x-api-key');
    if (!rawKey) {
      sendApiError(res, 401, 'unauthorized', 'Missing X-API-Key header.');
      return;
    }

    const tenant = authenticateApiKey(rawKey);
    if (!tenant) {
      sendApiError(res, 401, 'unauthorized', 'Invalid X-API-Key credential.');
      return;
    }

    const rl = rateLimiter.check(tenant.api_key_hash);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      sendApiError(
        res,
        429,
        'rate_limit_exceeded',
        `Rate limit of ${RATE_LIMIT_PER_MIN} requests/min exceeded. Retry after ${rl.retryAfterSec}s.`
      );
      return;
    }

    req.tenant = tenant;
    next();
  };
}
