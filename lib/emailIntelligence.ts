import type { OutlookMessage, EmailCategory } from './outlook';

type CategoryKey = EmailCategory['category'];

const CATEGORY_META: Record<CategoryKey, Pick<EmailCategory, 'category' | 'label'>> = {
  respond_fast: { category: 'respond_fast', label: 'Respond Fast' },
  timeline_approaching: { category: 'timeline_approaching', label: 'Timeline Approaching' },
  important: { category: 'important', label: 'Important but Not Urgent' },
  low_priority: { category: 'low_priority', label: 'Low Priority' },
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

  return { score: clamp(score, 0, 100), reasons };
}

export function categoriseOutlookEmail(msg: OutlookMessage): EmailCategory {
  const { score, reasons } = computeUrgencyScore(msg);

  let category: CategoryKey = 'important';
  if (score >= 65) category = 'respond_fast';
  else if (score >= 45) category = 'timeline_approaching';
  else if (score <= 18) category = 'low_priority';

  const meta = CATEGORY_META[category];
  const summary = msg.bodyPreview?.trim() ? msg.bodyPreview.trim() : '(No preview available)';

  const senderContextParts = [
    `${msg.from.name}${msg.from.email ? ` <${msg.from.email}>` : ''}`,
    `Importance: ${msg.importance}`,
    reasons.length ? `Signals: ${reasons.join(', ')}` : undefined,
  ].filter(Boolean);

  const suggestedAction =
    category === 'respond_fast'
      ? 'Reply now or delegate with a clear next step.'
      : category === 'timeline_approaching'
        ? 'Confirm timeline, owners, and deliverables.'
        : category === 'important'
          ? 'Add to your queue; reply with a crisp plan.'
          : 'Archive or skim later unless it becomes relevant.';

  return {
    category: meta.category,
    label: meta.label,
    urgencyScore: score,
    summary,
    suggestedAction,
    senderContext: senderContextParts.join(' · '),
  };
}

