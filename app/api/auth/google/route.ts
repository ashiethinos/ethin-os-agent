import { NextRequest, NextResponse } from 'next/server';
import { getIronSession } from 'iron-session';
import { cookies } from 'next/headers';
import { getOAuthClient, getAuthUrl } from '@/lib/gmail';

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

// ─── GET /api/auth/google ─────────────────────────────────────────────────────
// Two roles depending on whether a ?code= param is present:
//
//  1. No code  → User clicked "Connect Gmail" → redirect to Google OAuth screen
//  2. Has code → Google redirected back → exchange code for tokens → save to session

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  // ── Handle OAuth errors from Google (e.g. user denied access) ─────────────
  if (error) {
    console.error('[Auth] Google OAuth error:', error);
    return NextResponse.redirect(
      new URL(`/?auth_error=${encodeURIComponent(error)}`, req.url)
    );
  }

  // ── Step 1: No code — redirect user to Google consent screen ──────────────
  if (!code) {
    const authUrl = getAuthUrl();
    return NextResponse.redirect(authUrl);
  }

  // ── Step 2: Code received — exchange for tokens ────────────────────────────
  try {
    const oauthClient = getOAuthClient();

    const { tokens } = await oauthClient.getToken(code);

    if (!tokens.access_token) {
      throw new Error('No access token returned from Google');
    }

    // Save tokens to iron-session (server-side, httpOnly cookie)
    const session = await getIronSession<{
      tokens: typeof tokens;
      userEmail?: string;
    }>(await cookies(), SESSION_OPTIONS);

    session.tokens = tokens;

    // Optionally fetch the user's email to display in the UI
    try {
      oauthClient.setCredentials(tokens);
      const { google } = await import('googleapis');
      const oauth2 = google.oauth2({ version: 'v2', auth: oauthClient });
      const userInfo = await oauth2.userinfo.get();
      session.userEmail = userInfo.data.email ?? undefined;
    } catch {
      // Non-fatal — email display is optional
    }

    await session.save();

    console.log('[Auth] Google OAuth success — tokens saved to session');

    // Redirect back to the app homepage
    return NextResponse.redirect(new URL('/?auth_success=true', req.url));
  } catch (err: any) {
    console.error('[Auth] Token exchange failed:', err.message);
    return NextResponse.redirect(
      new URL(`/?auth_error=${encodeURIComponent('Token exchange failed')}`, req.url)
    );
  }
}

// ─── POST /api/auth/google (Sign out) ────────────────────────────────────────
// Call this to clear the session and disconnect Gmail.

export async function POST(req: NextRequest) {
  try {
    const session = await getIronSession(await cookies(), SESSION_OPTIONS);
    session.destroy();

    return NextResponse.json({ success: true, message: 'Signed out successfully' });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}