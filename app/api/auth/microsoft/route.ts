import { NextRequest, NextResponse } from 'next/server';
import { getIronSession } from 'iron-session';
import { cookies } from 'next/headers';
import { SESSION_OPTIONS } from '@/lib/session';
import { ConfidentialClientApplication } from '@azure/msal-node';
import { upsertMicrosoftTokenState } from '@/lib/msTokenStore';

// ─── MSAL Client ──────────────────────────────────────────────────────────────

function getMsalClient() {
  return new ConfidentialClientApplication({
    auth: {
      clientId: process.env.AZURE_CLIENT_ID!,
      authority: `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}`,
      clientSecret: process.env.AZURE_CLIENT_SECRET!,
    },
  });
}

// ─── Scopes ───────────────────────────────────────────────────────────────────

const SCOPES = [
  'openid',
  'profile',
  'email',
  'offline_access',
  'User.Read',
  // 'User.ReadBasic.All',
  'Mail.Read',
  'Mail.ReadWrite',
  'Mail.Send',
  'Calendars.ReadWrite',
  // 'People.Read',
  'Chat.ReadWrite',
  'OnlineMeetings.ReadWrite',
];

// ─── GET /api/auth/microsoft ──────────────────────────────────────────────────
// No ?code  → redirect to Microsoft login
// Has ?code → exchange for tokens → save session → redirect home

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');

  if (error) {
    console.error('[Auth] Microsoft OAuth error:', error, errorDescription);
    return NextResponse.redirect(
      new URL(`/?auth_error=${encodeURIComponent(errorDescription ?? error)}`, req.url)
    );
  }

  const msalClient = getMsalClient();

  // ── Step 1: No code — redirect to Microsoft consent screen ────────────────
  if (!code) {
    const authUrl = await msalClient.getAuthCodeUrl({
      scopes: SCOPES,
      redirectUri: process.env.AZURE_REDIRECT_URI!,
      prompt: 'select_account',
    });
    return NextResponse.redirect(authUrl);
  }

  // ── Step 2: Exchange code for tokens ──────────────────────────────────────
  try {
    const tokenResponse = await msalClient.acquireTokenByCode({
      code,
      scopes: SCOPES,
      redirectUri: process.env.AZURE_REDIRECT_URI!,
    });

    if (!tokenResponse?.accessToken) {
      throw new Error('No access token returned from Microsoft');
    }

    // Save to iron-session
    const session = await getIronSession<{
      tokens: {
        accessToken: string;
        expiresOn?: number;
        msRefreshToken?: string;
        msalCache?: string;
        msAccount?: any;
      };
      userEmail?: string;
      userName?: string;
    }>(await cookies(), SESSION_OPTIONS);

    const msalCache = msalClient.getTokenCache().serialize();

    session.tokens = {
      accessToken: tokenResponse.accessToken,
      expiresOn: tokenResponse.expiresOn ? tokenResponse.expiresOn.getTime() : undefined,
      msRefreshToken: (tokenResponse as any).refreshToken ?? undefined,
    };

    session.userEmail = tokenResponse.account?.username ?? undefined;
    session.userName = tokenResponse.account?.name ?? undefined;

    // Persist MSAL cache + account for silent refresh (best-effort).
    if (session.userEmail && tokenResponse.account) {
      const saved = await upsertMicrosoftTokenState({
        userEmail: session.userEmail,
        msalCache,
        msAccount: tokenResponse.account,
      });
      if (!saved.success) {
        console.warn('[Auth] Failed to persist Microsoft token state (Mongo).', saved.error);
      }
    }

    await session.save();

    console.log('[Auth] Microsoft OAuth success:', session.userEmail);
    return NextResponse.redirect(new URL('/?auth_success=true', req.url));
  } catch (err: any) {
    console.error('[Auth] Token exchange failed:', err.message);
    return NextResponse.redirect(
      new URL(`/?auth_error=${encodeURIComponent('Sign in failed. Please try again.')}`, req.url)
    );
  }
}

// ─── POST /api/auth/microsoft — Sign out ─────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const session = await getIronSession(await cookies(), SESSION_OPTIONS);
    session.destroy();
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}