import { getIronSession, IronSession } from 'iron-session';
import { cookies } from 'next/headers';

// ─── Session Shape ────────────────────────────────────────────────────────────

export interface SessionData {
  tokens?: {
    // Google OAuth tokens (google-auth-library)
    access_token?: string;
    refresh_token?: string;
    expiry_date?: number;
    scope?: string;
    token_type?: string;
    id_token?: string;

    // Microsoft tokens (msal)
    accessToken?: string;
    // store as ms epoch (or Date/string from older sessions)
    expiresOn?: number | Date | string;
    msRefreshToken?: string;
    msalCache?: string;
    msAccount?: any;
    account?: any;

    // Allow additional provider fields
    [key: string]: any;
  };
  userEmail?: string;
  userName?: string;
}

// ─── Session Config ───────────────────────────────────────────────────────────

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

// ─── Helpers ──────────────────────────────────────────────────────────────────

export async function getSession(): Promise<IronSession<SessionData>> {
  return getIronSession<SessionData>(await cookies(), SESSION_OPTIONS);
}

export async function requireAuth(): Promise<string | null> {
  const session = await getSession();
  const token = session.tokens?.access_token ?? session.tokens?.accessToken;
  return token ?? null;
}