import 'isomorphic-fetch';
import { getGraphClient } from './outlook';

async function findOneOnOneChatWithUser(
  client: ReturnType<typeof getGraphClient>,
  toUserEmail: string
): Promise<string | undefined> {
  // Best-effort: enumerate recent chats and match by members list.
  const chats = await client.api('/me/chats').top(50).get();
  const values = chats?.value ?? [];

  const oneOnOneChats = values.filter((c: any) => c.chatType === 'oneOnOne' && c.id);
  for (const c of oneOnOneChats) {
    try {
      const members = await client.api(`/chats/${c.id}/members`).top(50).get();
      const m = members?.value ?? [];
      const hasUser = m.some((mm: any) => {
        const email =
          mm?.email ??
          mm?.user?.mail ??
          mm?.user?.userPrincipalName ??
          mm?.userId ??
          '';
        return String(email).toLowerCase() === toUserEmail.toLowerCase();
      });
      if (hasUser) return c.id;
    } catch {
      // ignore and continue
    }
  }
  return undefined;
}

export async function sendTeamsMessage(
  accessToken: string,
  input: { toUserEmail: string; message: string }
): Promise<{ success: boolean; chatId?: string; error?: string }> {
  try {
    const client = getGraphClient(accessToken);

    const toUserEmail = input.toUserEmail?.trim();
    if (!toUserEmail) return { success: false, error: 'toUserEmail is required' };

    const message = input.message?.trim();
    if (!message) return { success: false, error: 'message is required' };

    // Create a 1:1 chat. If it already exists, Graph may return 409; in that
    // case we fall back to searching recent chats.
    let chatId: string | undefined;
    try {
      const created = await client.api('/chats').post({
        chatType: 'oneOnOne',
        members: [
          {
            '@odata.type': '#microsoft.graph.aadUserConversationMember',
            roles: ['owner'],
            'user@odata.bind': `https://graph.microsoft.com/v1.0/me`,
          },
          {
            '@odata.type': '#microsoft.graph.aadUserConversationMember',
            roles: ['owner'],
            'user@odata.bind': `https://graph.microsoft.com/v1.0/users('${toUserEmail}')`,
          },
        ],
      });
      chatId = created?.id;
    } catch (e: any) {
      // 409 Conflict often means the chat already exists.
      console.warn('[Teams] create chat failed (will try reuse):', e?.message ?? String(e));
    }

    if (!chatId) {
      chatId = await findOneOnOneChatWithUser(client, toUserEmail);
    }

    if (!chatId) return { success: false, error: 'Could not find or create a 1:1 chat.' };

    await client.api(`/chats/${chatId}/messages`).post({
      body: { contentType: 'text', content: message },
    });

    return { success: true, chatId };
  } catch (err: any) {
    console.error('[Teams] sendTeamsMessage error:', err.message);
    return { success: false, error: err.message };
  }
}

