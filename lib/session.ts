import { getIronSession, IronSession } from 'iron-session';
import { cookies } from 'next/headers';
import { Credentials } from 'google-auth-library';

// ─── Session Shape ────────────────────────────────────────────────────────────

export interface SessionData {
  tokens?: Credentials;       // Google OAuth tokens
  userEmail?: string;         // Connected Gmail address
}

// ─── Session Config ───────────────────────────────────────────────────────────
// Single source of truth — import this everywhere instead of
// copy-pasting the config object across routes.

export const SESSION_OPTIONS = {
  password: process.env.SESSION_SECRET!,
  cookieName: 'ethinos_session',
  cookieOptions: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    sameSite: 'lax' as const,
    maxAge: 60 * 60 * 24 * 30, // 30 days
  },
};

// ─── Get Session ──────────────────────────────────────────────────────────────

export async function getSession(): Promise<IronSession<SessionData>> {
  return getIronSession<SessionData>(await cookies(), SESSION_OPTIONS);
}

// ─── Auth Guard ───────────────────────────────────────────────────────────────
// Returns tokens if authenticated, null if not.
// Use in API routes that require Gmail / Calendar access.
//
// Usage:
//   const tokens = await requireAuth();
//   if (!tokens) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

export async function requireAuth(): Promise<Credentials | null> {
  const session = await getSession();
  if (!session.tokens?.access_token) return null;
  return session.tokens;
}