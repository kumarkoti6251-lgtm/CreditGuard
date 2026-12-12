import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { getDb, hashPassword, verifyPassword } from '../db.ts';
import type { UserRole } from '../types.ts';

export interface AuthSession {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  organization: string;
  borrowerId: string | null;
  expiresAt: number;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthSession;
    }
  }
}

const sessions = new Map<string, AuthSession>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function issueSessionToken(session: Omit<AuthSession, 'expiresAt'>): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { ...session, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function readBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 10 ? token : null;
}

export function extractSession(req: Request): AuthSession | null {
  const token = readBearerToken(req);
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return session;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const session = extractSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = session;
  next();
}

export function requireRole(role: UserRole) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const session = extractSession(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    if (session.role !== role) {
      res.status(403).json({ error: `This action requires a ${role} account.` });
      return;
    }
    req.authUser = session;
    next();
  };
}

export const authRouter = Router();

authRouter.post('/demo', (req: Request, res: Response) => {
  const requestedRole = req.body?.role === 'borrower' ? 'borrower' : 'lender';
  const targetEmail =
    requestedRole === 'lender'
      ? 'ananya.rao@kaverinbfc.in'
      : 'manjunath.kirana@example.in';

  const db = getDb();
  const row = db
    .prepare(
      'SELECT id, email, full_name, role, organization, borrower_id FROM users WHERE email = ?'
    )
    .get(targetEmail) as
    | {
        id: string;
        email: string;
        full_name: string;
        role: UserRole;
        organization: string;
        borrower_id: string | null;
      }
    | undefined;

  if (!row) {
    res.status(500).json({ error: 'Demo profile unavailable.' });
    return;
  }

  const sessionPayload = {
    userId: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    organization: row.organization,
    borrowerId: row.borrower_id,
  };
  const token = issueSessionToken(sessionPayload);

  res.json({ token, user: sessionPayload });
});

authRouter.post('/login', (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(
      'SELECT id, email, full_name, role, organization, password_hash, borrower_id FROM users WHERE email = ?'
    )
    .get(email) as
    | {
        id: string;
        email: string;
        full_name: string;
        role: UserRole;
        organization: string;
        password_hash: string;
        borrower_id: string | null;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const sessionPayload = {
    userId: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    organization: row.organization,
    borrowerId: row.borrower_id,
  };
  const token = issueSessionToken(sessionPayload);

  res.json({ token, user: sessionPayload });
});

authRouter.post('/register', (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 80) : '';
  const organization =
    typeof req.body?.organization === 'string' ? req.body.organization.trim().slice(0, 100) : '';
  const role: UserRole = req.body?.role === 'lender' ? 'lender' : 'borrower';

  if (!email.includes('@') || email.length < 5 || email.length > 120) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (fullName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = `USR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const borrowerId = role === 'borrower' ? 'BRW-1001' : null;
  const orgName = organization || (role === 'lender' ? 'Cooperative Credit Branch' : 'Independent Borrower');

  db.prepare(
    `INSERT INTO users (id, email, full_name, role, organization, password_hash, borrower_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, email, fullName, role, orgName, hashPassword(password), borrowerId, new Date().toISOString());

  const sessionPayload = {
    userId,
    email,
    fullName,
    role,
    organization: orgName,
    borrowerId,
  };
  const token = issueSessionToken(sessionPayload);

  res.status(201).json({ token, user: sessionPayload });
});

authRouter.get('/me', requireAuth, (req: Request, res: Response) => {
  res.json({ user: req.authUser });
});

authRouter.post('/logout', (req: Request, res: Response) => {
  const token = readBearerToken(req);
  if (token) sessions.delete(token);
  res.json({ ok: true });
});
