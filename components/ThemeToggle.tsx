'use client';

import { useEffect, useMemo, useState } from 'react';

type StoredTheme = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'ethinos:theme';

function resolveInitialTheme(): StoredTheme {
  if (typeof window === 'undefined') return 'system';
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'system';
}

function systemPrefersDark(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState<StoredTheme>('system');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const initial = resolveInitialTheme();
    setTheme(initial);
    setMounted(true);
  }, []);

  const isDark = useMemo(() => {
    if (!mounted) return false;
    if (theme === 'dark') return true;
    if (theme === 'light') return false;
    return systemPrefersDark();
  }, [mounted, theme]);

  useEffect(() => {
    if (!mounted) return;

    const root = document.documentElement;
    if (isDark) root.dataset.theme = 'dark';
    else delete root.dataset.theme;
  }, [mounted, isDark]);

  function toggle() {
    const root = document.documentElement;
    const next: StoredTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }

  return (
    <>
      <style>{`
        .tt {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 10px;
          border-radius: 10px;
          border: 1px solid #E5E7EB;
          background: rgba(255,255,255,0.85);
          cursor: pointer;
          color: #374151;
          font-size: 12px;
          font-weight: 700;
          transition: transform 160ms ease, box-shadow 160ms ease, background 160ms ease, border-color 160ms ease;
          user-select: none;
        }

        .tt:hover {
          transform: translateY(-1px);
          box-shadow: 0 10px 20px rgba(37,99,235,0.10);
          border-color: rgba(191,219,254,0.95);
        }

        .tt-ic {
          width: 14px;
          height: 14px;
          flex-shrink: 0;
        }

        html[data-theme="dark"] .tt {
          background: rgba(11,18,32,0.55);
          border-color: rgba(148,163,184,0.20);
          color: rgba(229,231,235,0.95);
          box-shadow: 0 10px 30px rgba(0,0,0,0.25);
        }

        html[data-theme="dark"] .tt:hover {
          border-color: rgba(129,140,248,0.35);
          box-shadow: 0 10px 30px rgba(0,0,0,0.35);
        }
      `}</style>

      <button className="tt" onClick={toggle} type="button" aria-label="Toggle theme">
        {isDark ? (
          // Sun icon
          <svg className="tt-ic" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          // Moon icon
          <svg className="tt-ic" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M21 12.8A8.5 8.5 0 0 1 11.2 3 7 7 0 1 0 21 12.8Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
        {isDark ? 'Light' : 'Dark'}
      </button>
    </>
  );
}

