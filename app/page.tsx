import { getSession } from '@/lib/session';
import { getUpcomingEvents } from '@/lib/calendar';
import { getAuthenticatedClient } from '@/lib/gmail';
import ChatWindow from '@/components/ChatWindow';
import QuickActionButton from '@/components/QuickActionButton';
import Link from 'next/link';

// ─── Page (Server Component) ──────────────────────────────────────────────────

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ auth_success?: string; auth_error?: string }>;
}) {
  const sp = (await searchParams) ?? {};
  const session = await getSession();
  const isConnected = Boolean(session.tokens?.access_token);

  // Fetch upcoming events if authenticated
  let events: any[] = [];
  if (isConnected && session.tokens) {
    try {
      const auth = getAuthenticatedClient(session.tokens);
      const result = await getUpcomingEvents(auth, 3);
      events = result.events ?? [];
    } catch {
      // Non-fatal — sidebar just shows empty
    }
  }

  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <main className="min-h-screen bg-gray-50">

      {/* Top Nav */}
      <nav className="bg-white border-b border-gray-100 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center">
            <span className="text-white text-xs font-bold">E</span>
          </div>
          <span className="text-sm font-semibold text-gray-900">EthinOS</span>
          <span className="text-xs text-gray-400 ml-1">AI Chief of Staff</span>
        </div>

        <div className="flex items-center gap-3">
          {isConnected ? (
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-400"></span>
              <span className="text-xs text-gray-500">
                {session.userEmail ?? 'Gmail connected'}
              </span>
              <form action="/api/auth/google" method="POST">
                <button
                  type="submit"
                  className="text-xs text-gray-400 hover:text-gray-600 underline ml-2"
                >
                  Disconnect
                </button>
              </form>
            </div>
          ) : (
            <Link
              href="/api/auth/google"
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Connect Gmail
            </Link>
          )}
        </div>
      </nav>

      {/* Auth banners */}
      {sp.auth_success && (
        <div className="bg-green-50 border-b border-green-100 px-6 py-2 text-sm text-green-700">
          ✅ Gmail connected successfully. EthinOS can now send emails and read your calendar.
        </div>
      )}
      {sp.auth_error && (
        <div className="bg-red-50 border-b border-red-100 px-6 py-2 text-sm text-red-700">
          ❌ Connection failed: {sp.auth_error}. Please try again.
        </div>
      )}

      {/* Body */}
      <div className="max-w-6xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 h-[calc(100vh-64px)]">

        {/* Chat — takes full height */}
        <div className="h-full min-h-0">
          <ChatWindow />
        </div>

        {/* Sidebar */}
        <div className="flex flex-col gap-4 overflow-y-auto pb-6">

          {/* Date card */}
          <div className="bg-white rounded-2xl border border-gray-100 px-5 py-4">
            <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Today</p>
            <p className="text-sm font-medium text-gray-900">{today}</p>
          </div>

          {/* Agenda card */}
          <div className="bg-white rounded-2xl border border-gray-100 px-5 py-4 flex-1">
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm font-medium text-gray-900">Upcoming</p>
              <span className="text-xs text-gray-400">Next 3 days</span>
            </div>

            {!isConnected ? (
              <div className="text-center py-6">
                <p className="text-sm text-gray-400 mb-3">Connect Gmail to see your calendar</p>
                <Link
                  href="/api/auth/google"
                  className="text-xs px-4 py-2 rounded-full bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                >
                  Connect Gmail
                </Link>
              </div>
            ) : events.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6">No upcoming events</p>
            ) : (
              <div className="space-y-3">
                {events.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            )}
          </div>

          {/* Quick actions */}
          <div className="bg-white rounded-2xl border border-gray-100 px-5 py-4">
            <p className="text-sm font-medium text-gray-900 mb-3">Quick actions</p>
            <div className="space-y-2">
              {[
                { label: '📰 Morning briefing', prompt: 'Give me my morning digital marketing news briefing' },
                { label: '📅 Deadline check', prompt: 'What deadlines do I have in the next 2 days?' },
                { label: '📬 Pending replies', prompt: 'Search my Gmail for emails I haven\'t replied to from this week' },
              ].map((action) => (
                <QuickActionButton key={action.label} label={action.label} prompt={action.prompt} />
              ))}
            </div>
          </div>

        </div>
      </div>
    </main>
  );
}

// ─── Event Card ───────────────────────────────────────────────────────────────

function EventCard({ event }: { event: any }) {
  return (
    <div className="flex gap-3 items-start">
      <div className="w-1 rounded-full bg-blue-400 self-stretch flex-shrink-0 min-h-[36px]" />
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-800 truncate">{event.title}</p>
        <p className="text-xs text-gray-400 mt-0.5">{event.date}</p>
        <p className="text-xs text-gray-500">{event.time}</p>
        {event.meetLink && (
          <a
            href={event.meetLink}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-blue-500 hover:underline mt-0.5 inline-block"
          >
            Join Meet →
          </a>
        )}
      </div>
    </div>
  );
}
