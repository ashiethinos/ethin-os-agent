import { getGraphClient } from './outlook';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ResolvedContact {
  name: string;
  email: string;
  jobTitle?: string;
  department?: string;
  officeLocation?: string;
}

// ─── Resolve Contact by Name ──────────────────────────────────────────────────
// "Rahul from marketing" → { name: "Rahul Sharma", email: "rahul@ethinos.com", department: "Marketing" }

export async function resolveContact(
  accessToken: string,
  name: string,
  hint?: string // e.g. "from marketing", "in tech"
): Promise<{ success: boolean; contacts?: ResolvedContact[]; error?: string }> {
  try {
    const client = getGraphClient(accessToken);

    // Search using People API — returns contacts ranked by interaction frequency
    const response = await client
      .api('/me/people')
      .search(name)
      .select('displayName,emailAddresses,jobTitle,department,officeLocation')
      .top(5)
      .get();

    let contacts: ResolvedContact[] = (response.value ?? [])
      .filter((p: any) => p.emailAddresses?.length > 0)
      .map((p: any): ResolvedContact => ({
        name: p.displayName ?? name,
        email: p.emailAddresses[0].address,
        jobTitle: p.jobTitle,
        department: p.department,
        officeLocation: p.officeLocation,
      }));

    // Fallback: Search org directory (users) so "by name" works even without prior interaction.
    if (contacts.length === 0) {
      const dir = await client
        .api('/users')
        .header('ConsistencyLevel', 'eventual')
        .search(`"displayName:${name}"`)
        .select('displayName,mail,userPrincipalName,jobTitle,department,officeLocation')
        .top(10)
        .get();

      contacts = (dir.value ?? [])
        .map((u: any): ResolvedContact | null => {
          const email = u.mail ?? u.userPrincipalName ?? '';
          if (!email) return null;
          return {
            name: u.displayName ?? name,
            email,
            jobTitle: u.jobTitle,
            department: u.department,
            officeLocation: u.officeLocation,
          };
        })
        .filter(Boolean) as ResolvedContact[];
    }

    // If hint provided (e.g. "from marketing"), filter by department
    if (hint && contacts.length > 1) {
      const hintLower = hint.toLowerCase();
      const filtered = contacts.filter(c =>
        c.department?.toLowerCase().includes(hintLower) ||
        c.jobTitle?.toLowerCase().includes(hintLower) ||
        c.officeLocation?.toLowerCase().includes(hintLower)
      );
      if (filtered.length > 0) contacts = filtered;
    }

    return { success: true, contacts };
  } catch (err: any) {
    console.error('[Contacts] resolveContact error:', err.message);
    return { success: false, error: err.message };
  }
}

// ─── Format for Claude ────────────────────────────────────────────────────────
// Returns a readable string of contact options for Claude to reason about

export function formatContactsForAgent(contacts: ResolvedContact[]): string {
  if (contacts.length === 0) return 'No contacts found with that name.';

  if (contacts.length === 1) {
    const c = contacts[0];
    return `Found: ${c.name} (${c.email})${c.department ? ` — ${c.department}` : ''}`;
  }

  return `Found ${contacts.length} matches:\n` + contacts
    .map((c, i) => `${i + 1}. ${c.name} (${c.email})${c.department ? ` — ${c.department}` : ''}`)
    .join('\n');
}