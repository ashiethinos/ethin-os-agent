import type { OutlookMessage, EmailCategory } from './outlook';

type CategoryKey = EmailCategory['category'];

const CATEGORY_META: Record<CategoryKey, Pick<EmailCategory, 'category' | 'label'>> = {
  deadline_approaching: { category: 'deadline_approaching', label: 'Deadline Approaching' },
  respond_on_priority: { category: 'respond_on_priority', label: 'Respond On Priority' },
  waiting_for_response: { category: 'waiting_for_response', label: 'Waiting for Response' },
};

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function includesAny(haystack: string, needles: string[]) {
  const h = haystack.toLowerCase();
  return needles.some(n => h.includes(n));
}

function detectAutoReply(text: string): boolean {
  const t = text.toLowerCase();
  return includesAny(t, [
    'automatic reply',
    'auto-reply',
    'autoreply',
    'out of office',
    'ooo',
    'i am currently unavailable',
    'i’m currently unavailable',
    "i'm currently unavailable",
    'will respond as soon as',
    'thank you for your email',
    'scheduled doctor',
    'doctor’s appointment',
    "doctor's appointment",
  ]);
}

function detectTimelineSignals(text: string): { score: number; signal?: string } {
  const t = text.toLowerCase();
  const patterns: Array<{ re: RegExp; score: number; label: string }> = [
    { re: /\b(asap|urgent|immediately|right away|today)\b/i, score: 45, label: 'ASAP/urgent language' },
    { re: /\b(eod|end of day)\b/i, score: 35, label: 'EOD deadline' },
    { re: /\b(tomorrow)\b/i, score: 30, label: 'Tomorrow mentioned' },
    { re: /\b(this week)\b/i, score: 20, label: 'This week mentioned' },
    { re: /\b(deadline|due date|by\s+\w+day)\b/i, score: 25, label: 'Deadline language' },
    { re: /\b(follow up|reminder|nudge)\b/i, score: 15, label: 'Follow-up language' },
  ];

  for (const p of patterns) {
    if (p.re.test(t)) return { score: p.score, signal: p.label };
  }
  return { score: 0 };
}

function detectSpamOrMarketing(text: string): boolean {
  const t = text.toLowerCase();

  // Don't treat auto-replies (OOO, "will respond as soon as", etc.) as spam/marketing.
  if (detectAutoReply(t)) return false;

  const indicators = [
    'unsubscribe',
    'opt out',
    'manage preferences',
    'view in browser',
    'newsletter',
    'mailing list',
    'promo',
    'promotion',
    'promotional',
    'special offer',
    'limited time',
    'sale',
    'discount',
    'coupon',
    'deal',
    'webinar',
    'registration',
    'act now',
    'buy now',
    'free trial',
    'offer ends',
    'congratulations',
    'winner',
    'selected you',
    'reward',
    'gift',
    'gift card',
    'today only',
  ];

  if (includesAny(t, indicators)) return true;

  // Common marketing template patterns
  if (/\b(to unsubscribe|click here to unsubscribe)\b/i.test(text)) return true;
  if (/\b(you are receiving|why am i receiving)\b/i.test(text)) return true;
  if (/\b(unlock|verify|confirm).{0,20}\b(account|email|subscription)\b/i.test(text) && /(newsletter|promo|offer|deal)/i.test(text)) {
    return true;
  }

  return false;
}

function detectCompletionOrDone(text: string): boolean {
  const t = text.toLowerCase();

  const completionWords = ['done', 'completed', 'finished', 'resolved', 'closed'];
  const taskContextWords = ['task', 'ticket', 'issue', 'work', 'deliverable', 'project', 'milestone', 'assignment', 'action'];

  const hasCompletion = includesAny(t, completionWords);
  const hasTaskContext = includesAny(t, taskContextWords);
  if (hasCompletion && hasTaskContext) return true;

  // Status-style / explicit confirmations
  if (/\bstatus\b\s*[:=-]\s*(done|completed|finished|resolved|closed)\b/i.test(t)) return true;
  if (/\b(marked|set)\b\s*(as\s*)?(done|complete|completed|finished|resolved|closed)\b/i.test(t)) return true;

  // Direct completion claims that usually imply work context.
  if (/\b(i|we)\b.*\b(have\s+)?(completed|finished|resolved|closed)\b/i.test(t) && hasTaskContext) return true;

  return false;
}

function computeUrgencyScore(msg: OutlookMessage): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;

  if (!msg.isRead) {
    score += 18;
    reasons.push('Unread');
  }

  if (msg.importance === 'high') {
    score += 20;
    reasons.push('Marked high importance');
  } else if (msg.importance === 'low') {
    score -= 8;
    reasons.push('Marked low importance');
  }

  const combined = `${msg.subject}\n${msg.bodyPreview}`;

  // Auto-replies (OOO, "available after 2pm", etc.) should NOT be treated as urgent.
  if (detectAutoReply(combined)) {
    score -= 35;
    reasons.push('Auto-reply/OOO');
  }

  const timeline = detectTimelineSignals(combined);
  if (timeline.score > 0) {
    // If it looks like an auto-reply, timeline phrases like "today" shouldn't spike urgency.
    const dampen = detectAutoReply(combined) ? 0.25 : 1;
    score += timeline.score * dampen;
    if (timeline.signal) reasons.push(dampen < 1 ? `${timeline.signal} (dampened)` : timeline.signal);
  }

  if (includesAny(combined, ['invoice', 'payment', 'po', 'contract', 'agreement'])) {
    score += 10;
    reasons.push('Commercial/legal keywords');
  }

  if (includesAny(combined, ['fyi', 'newsletter', 'no action required', 'promo', 'sale'])) {
    score -= 10;
    reasons.push('FYI/promotional keywords');
  }

  // If the email indicates the task/work is already completed, it should not be treated as “deadline approaching”.
  // We intentionally cap the score so it stays out of the deadline/respond buckets.
  if (detectCompletionOrDone(combined)) {
    score = Math.min(score, 15);
    reasons.push('Completion/Done signals');
  }

  return { score: clamp(score, 0, 100), reasons };
}

export function categoriseOutlookEmail(msg: OutlookMessage): EmailCategory {
  const { score, reasons } = computeUrgencyScore(msg);
  const combined = `${msg.subject}\n${msg.bodyPreview}`;
  const isSpamOrMarketing = detectSpamOrMarketing(combined);

  let category: CategoryKey = 'waiting_for_response';
  if (score >= 65) category = 'respond_on_priority';
  else if (score >= 45) category = 'deadline_approaching';

  const meta = CATEGORY_META[category];
  const summary = msg.bodyPreview?.trim() ? msg.bodyPreview.trim() : '(No preview available)';

  const senderContextParts = [
    `${msg.from.name}${msg.from.email ? ` <${msg.from.email}>` : ''}`,
    `Importance: ${msg.importance}`,
    reasons.length ? `Signals: ${reasons.join(', ')}` : undefined,
  ].filter(Boolean);

  const suggestedAction =
    category === 'respond_on_priority'
      ? 'Reply now or delegate with a clear next step.'
      : category === 'deadline_approaching'
        ? 'Confirm timeline, owners, and deliverables.'
        : 'Add to your queue; respond when you can with a crisp plan.';

  return {
    category: meta.category,
    label: meta.label,
    urgencyScore: score,
    summary,
    suggestedAction,
    senderContext: senderContextParts.join(' · '),
    isSpamOrMarketing,
  };
}

