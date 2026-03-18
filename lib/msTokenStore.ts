import { getDb } from './mongodb';

type MsTokenDoc = {
  _id: string; // userEmail (lowercased)
  msalCache: string;
  msAccount: any;
  updatedAt: Date;
  createdAt: Date;
};

function key(email: string) {
  return email.trim().toLowerCase();
}

export async function upsertMicrosoftTokenState(input: {
  userEmail: string;
  msalCache: string;
  msAccount: any;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const db = await getDb();
    const now = new Date();
    const _id = key(input.userEmail);

    await db.collection<MsTokenDoc>('ms_tokens').updateOne(
      { _id },
      {
        $set: {
          msalCache: input.msalCache,
          msAccount: input.msAccount,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true }
    );

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message ?? 'Failed to persist Microsoft token state' };
  }
}

export async function getMicrosoftTokenState(input: {
  userEmail: string;
}): Promise<{ success: boolean; msalCache?: string; msAccount?: any; error?: string }> {
  try {
    const db = await getDb();
    const _id = key(input.userEmail);
    const doc = await db.collection<MsTokenDoc>('ms_tokens').findOne({ _id });
    if (!doc) return { success: true, msalCache: undefined, msAccount: undefined };
    return { success: true, msalCache: doc.msalCache, msAccount: doc.msAccount };
  } catch (err: any) {
    return { success: false, error: err?.message ?? 'Failed to read Microsoft token state' };
  }
}

