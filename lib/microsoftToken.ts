import { ConfidentialClientApplication } from '@azure/msal-node';
import type { IronSession } from 'iron-session';
import type { SessionData } from './session';
import { getMicrosoftTokenState, upsertMicrosoftTokenState } from './msTokenStore';

const SCOPES = [
  'offline_access',
  'User.Read',
  'Mail.Read',
  'Mail.ReadWrite',
  'Mail.Send',
  'Calendars.ReadWrite',
  'Chat.ReadWrite',
  'OnlineMeetings.ReadWrite',
];

function getMsalClient() {
  return new ConfidentialClientApplication({
    auth: {
      clientId: process.env.AZURE_CLIENT_ID!,
      authority: `https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}`,
      clientSecret: process.env.AZURE_CLIENT_SECRET!,
    },
  });
}

function nowMs() {
  return Date.now();
}

function parseExpiresOnMs(expiresOn?: unknown): number | undefined {
  if (!expiresOn) return undefined;
  if (typeof expiresOn === 'number') return expiresOn;
  if (expiresOn instanceof Date) return expiresOn.getTime();
  if (typeof expiresOn === 'string') {
    const d = new Date(expiresOn);
    return Number.isNaN(d.getTime()) ? undefined : d.getTime();
  }
  return undefined;
}

function base64UrlDecode(input: string): string {
  const pad = '='.repeat((4 - (input.length % 4)) % 4);
  const b64 = (input + pad).replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(b64, 'base64').toString('utf8');
}

function getJwtExpMs(jwt?: string): number | undefined {
  if (!jwt) return undefined;
  const parts = jwt.split('.');
  if (parts.length < 2) return undefined;
  try {
    const payload = JSON.parse(base64UrlDecode(parts[1]));
    const exp = payload?.exp;
    return typeof exp === 'number' ? exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Returns a valid Microsoft Graph access token. If expired and refresh token is available,
 * refreshes it and persists back into the session.
 */
export async function getMicrosoftAccessToken(
  session: IronSession<SessionData>
): Promise<{ success: true; accessToken: string } | { success: false; error: string }> {
  const accessToken = session.tokens?.accessToken;
  const refreshToken = session.tokens?.msRefreshToken;
  let msalCache = session.tokens?.msalCache;
  let msAccount = session.tokens?.msAccount;
  const expiresOnMs = parseExpiresOnMs(session.tokens?.expiresOn) ?? getJwtExpMs(accessToken);

  // Prefer server-side stored token state (Mongo) if available.
  if ((!msalCache || !msAccount) && session.userEmail) {
    const stored = await getMicrosoftTokenState({ userEmail: session.userEmail });
    if (stored.success) {
      msalCache = msalCache ?? stored.msalCache;
      msAccount = msAccount ?? stored.msAccount;
    }
  }

  // 2 minute buffer to avoid edge-of-expiry failures.
  const stillValid = accessToken && expiresOnMs && expiresOnMs - nowMs() > 2 * 60 * 1000;
  if (stillValid) return { success: true, accessToken };

  if (!refreshToken) {
    // If we have MSAL cache + account, attempt silent acquisition (recommended).
    if (msalCache && msAccount) {
      try {
        const msal = getMsalClient();
        msal.getTokenCache().deserialize(msalCache);
        const tokenResponse = await msal.acquireTokenSilent({
          account: msAccount,
          scopes: SCOPES,
        });

        const newAccessToken = tokenResponse?.accessToken;
        if (newAccessToken) {
          const newCache = msal.getTokenCache().serialize();
          const newAccount = tokenResponse.account ?? msAccount;

          session.tokens = {
            ...(session.tokens ?? {}),
            accessToken: newAccessToken,
            expiresOn: tokenResponse.expiresOn ? tokenResponse.expiresOn.getTime() : expiresOnMs,
          };
          await session.save();

          // Persist refreshed cache server-side (best-effort).
          if (session.userEmail) {
            await upsertMicrosoftTokenState({ userEmail: session.userEmail, msalCache: newCache, msAccount: newAccount });
          }
          return { success: true, accessToken: newAccessToken };
        }
      } catch (e: any) {
        // Fall through to best-effort access token below.
        void e;
      }
    }

    // Do NOT return an expired/unknown token. Force re-connect.
    return { success: false, error: 'Microsoft session expired. Please reconnect Outlook/Teams.' };
  }

  try {
    const msal = getMsalClient();
    if (msalCache) {
      try {
        msal.getTokenCache().deserialize(msalCache);
      } catch {}
    }
    const tokenResponse = await msal.acquireTokenByRefreshToken({
      refreshToken,
      scopes: SCOPES,
    });

    const newAccessToken = tokenResponse?.accessToken;
    if (!newAccessToken) return { success: false, error: 'Failed to refresh Microsoft token.' };

    session.tokens = {
      ...(session.tokens ?? {}),
      accessToken: newAccessToken,
      expiresOn: tokenResponse.expiresOn ? tokenResponse.expiresOn.getTime() : expiresOnMs,
      msRefreshToken: (tokenResponse as any).refreshToken ?? refreshToken,
    };

    await session.save();

    // Persist cache/account server-side (best-effort).
    if (session.userEmail) {
      await upsertMicrosoftTokenState({
        userEmail: session.userEmail,
        msalCache: msal.getTokenCache().serialize(),
        msAccount: tokenResponse.account ?? msAccount,
      });
    }
    return { success: true, accessToken: newAccessToken };
  } catch (err: any) {
    return { success: false, error: 'Microsoft session expired. Please reconnect Outlook/Teams.' };
  }
}

