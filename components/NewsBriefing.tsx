'use client';

import { useState, useEffect } from 'react';

interface NewsItem {
  headline: string;
  what: string;
  why: string;
}

interface BriefingData {
  items: NewsItem[];
  hotTake: string;
  date: string;
  industry: string;
}

const DEFAULT_INDUSTRY =
  'digital marketing, AI tools, Google Ads, Meta Ads, SEO, MarTech';

const STORAGE_KEY_PREFIX = 'ethinos:newsBriefing:';

function getStorageKey(industry: string) {
  return `${STORAGE_KEY_PREFIX}${industry.toLowerCase()}`;
}

function loadCachedBriefing(industry: string): BriefingData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getStorageKey(industry));
    if (!raw) return null;
    return JSON.parse(raw) as BriefingData;
  } catch {
    return null;
  }
}

function saveCachedBriefing(industry: string, briefing: BriefingData) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(industry), JSON.stringify(briefing));
  } catch {
    // ignore storage errors
  }
}

type NewsBriefingProps = {
  onIndustryChange?: (industry: string) => void;
};

export default function NewsBriefing({ onIndustryChange }: NewsBriefingProps) {
  const [industry, setIndustry] = useState('');
  const [inputValue, setInputValue] = useState('');
  const [briefing, setBriefing] = useState<BriefingData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const cached = loadCachedBriefing(DEFAULT_INDUSTRY);
    if (cached) {
      setBriefing(cached);
      setIndustry(DEFAULT_INDUSTRY);
      onIndustryChange?.(DEFAULT_INDUSTRY);
      return;
    }
    fetchNews(DEFAULT_INDUSTRY);
    // we only want this to run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function fetchNews(industryQuery: string) {
    const cached = loadCachedBriefing(industryQuery);
    if (cached) {
      setBriefing(cached);
      setIndustry(industryQuery);
      onIndustryChange?.(industryQuery);
      return;
    }

    setLoading(true);
    setError('');
    setBriefing(null);

    try {
      const res = await fetch('/api/news', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ industry: industryQuery }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not get news.');

      setBriefing(data);
      setIndustry(industryQuery);
      onIndustryChange?.(industryQuery);
      saveCachedBriefing(industryQuery, data);
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleCustomSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = inputValue.trim();
    if (!q) return;
    fetchNews(q);
    setInputValue('');
  }

  return (
    <>
      <style>{`
        .news-input-row {
          display: flex;
          gap: 6px;
          margin-bottom: 16px;
        }

        .news-input {
          flex: 1;
          font-size: 11px;
          font-family: 'DM Sans', sans-serif;
          padding: 6px 10px;
          border: 1px solid #E8E6E1;
          border-radius: 6px;
          background: #F7F6F3;
          color: #1A1A1A;
          outline: none;
          transition: border-color 0.15s;
        }

        .news-input::placeholder { color: #BBB; }
        .news-input:focus { border-color: #1A1A1A; background: #FFF; }

        .news-fetch-btn {
          font-size: 11px;
          font-weight: 500;
          font-family: 'DM Sans', sans-serif;
          padding: 6px 10px;
          border-radius: 6px;
          border: 1px solid #1A1A1A;
          background: #1A1A1A;
          color: #FFF;
          cursor: pointer;
          transition: opacity 0.15s;
          white-space: nowrap;
        }

        .news-fetch-btn:hover { opacity: 0.8; }
        .news-fetch-btn:disabled { opacity: 0.4; cursor: not-allowed; }

        .industry-tag {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 10px;
          font-weight: 500;
          color: #888;
          background: #F7F6F3;
          border: 1px solid #E8E6E1;
          padding: 3px 8px;
          border-radius: 20px;
          margin-bottom: 14px;
          max-width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        /* Loading skeleton */
        .skeleton-item {
          margin-bottom: 14px;
          padding-bottom: 14px;
          border-bottom: 1px solid #F0EEE9;
        }

        .skeleton-line {
          height: 10px;
          border-radius: 4px;
          background: linear-gradient(90deg, #F0EEE9 25%, #E8E6E1 50%, #F0EEE9 75%);
          background-size: 200% 100%;
          animation: shimmer 1.4s infinite;
          margin-bottom: 6px;
        }

        @keyframes shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }

        /* News items */
        .news-item {
          padding: 12px 0;
          border-bottom: 1px solid #F0EEE9;
        }

        .news-item:last-child { border-bottom: none; }

        .news-num {
          font-size: 9px;
          font-family: 'DM Mono', monospace;
          font-weight: 500;
          color: #CCC;
          letter-spacing: 0.06em;
          margin-bottom: 4px;
        }

        .news-headline {
          font-size: 12px;
          font-weight: 600;
          color: #1A1A1A;
          line-height: 1.4;
          margin-bottom: 5px;
          letter-spacing: -0.01em;
        }

        .news-meta {
          font-size: 11px;
          color: #888;
          line-height: 1.5;
          margin-bottom: 3px;
        }

        .news-meta strong {
          color: #555;
          font-weight: 500;
        }

        .hot-take {
          margin-top: 14px;
          padding: 10px 12px;
          background: #1A1A1A;
          border-radius: 8px;
        }

        .hot-take-label {
          font-size: 9px;
          font-weight: 600;
          color: #888;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          margin-bottom: 4px;
        }

        .hot-take-text {
          font-size: 11px;
          color: #F7F6F3;
          line-height: 1.5;
          font-style: italic;
        }

        .news-error {
          font-size: 11px;
          color: #EF4444;
          padding: 10px 0;
          text-align: center;
        }

        .refresh-btn {
          display: block;
          font-size: 11px;
          color: #AAA;
          background: none;
          border: none;
          cursor: pointer;
          font-family: 'DM Sans', sans-serif;
          margin-top: 12px;
          text-decoration: underline;
          text-align: center;
          width: 100%;
        }

        .refresh-btn:hover { color: #666; }
      `}</style>

      {/* Topic input */}
      <form className="news-input-row" onSubmit={handleCustomSearch}>
        <input
          type="text"
          className="news-input"
          placeholder="Type a topic, like shopping apps or travel"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
        />
        <button
          type="submit"
          className="news-fetch-btn"
          disabled={loading || !inputValue.trim()}
        >
          {loading ? 'Loading…' : 'Show news'}
        </button>
      </form>

      {/* Active topic tag */}
      {industry && !loading && (
        <div className="industry-tag">
          Topic: {industry.length > 40 ? industry.slice(0, 40) + '…' : industry}
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div>
          {[...Array(3)].map((_, i) => (
            <div key={i} className="skeleton-item">
              <div className="skeleton-line" style={{ width: '40%', marginBottom: 8 }} />
              <div className="skeleton-line" style={{ width: '100%' }} />
              <div className="skeleton-line" style={{ width: '85%' }} />
            </div>
          ))}
        </div>
      )}

      {/* Error state */}
      {error && !loading && (
        <div>
          <p className="news-error">
            I could not load the news. Please try again.
          </p>
          <button className="refresh-btn" onClick={() => fetchNews(industry || DEFAULT_INDUSTRY)}>
            Try again
          </button>
        </div>
      )}

      {/* News items */}
      {briefing && !loading && (
        <div>
          {briefing.items.map((item, i) => (
            <div key={i} className="news-item">
              <div className="news-num">0{i + 1}</div>
              <div className="news-headline">{item.headline}</div>
              <div className="news-meta">
                <strong>What: </strong>{item.what}
              </div>
              <div className="news-meta">
                <strong>Why: </strong>{item.why}
              </div>
            </div>
          ))}

          {briefing.hotTake && (
            <div className="hot-take">
              <div className="hot-take-label">🔥 Hot take</div>
              <div className="hot-take-text">{briefing.hotTake}</div>
            </div>
          )}

          <button
            className="refresh-btn"
            onClick={() => fetchNews(industry || DEFAULT_INDUSTRY)}
          >
            ↺ Refresh
          </button>
        </div>
      )}
    </>
  );
}
