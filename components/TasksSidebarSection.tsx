'use client';

import { useEffect, useMemo, useState } from 'react';

type TaskStatus = 'notStarted' | 'inProgress' | 'completed';

type Task = {
  id: string;
  title: string;
  status: TaskStatus;
  dueDate?: string;
  assignedTo?: string;
  assignedEmail?: string;
  linkedEmailId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

type ApiResp =
  | { success: true; tasks: Task[] }
  | { success: false; error: string }
  | { error: string };

function formatDue(iso?: string) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  notStarted: 'Not started',
  inProgress: 'In progress',
  completed: 'Done',
};

const STATUS_COLOR: Record<TaskStatus, { bg: string; border: string; text: string }> = {
  notStarted: { bg: '#FEFCE8', border: '#FEF08A', text: '#854D0E' },
  inProgress: { bg: '#EFF6FF', border: '#BFDBFE', text: '#1D4ED8' },
  completed: { bg: '#F0FDF4', border: '#BBF7D0', text: '#166534' },
};

export default function TasksSidebarSection() {
  const [data, setData] = useState<ApiResp | null>(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'active' | 'all'>('active');

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/tasks?limit=50');
      const json = (await res.json()) as ApiResp;
      setData(json);
    } catch (e: any) {
      setData({ error: e?.message ?? 'Failed to load tasks' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const tasks = useMemo(() => {
    if (!data || 'error' in data) return [];
    if (!('success' in data) || !data.success) return [];
    const all = data.tasks ?? [];
    const withoutCompleted = all.filter(t => t.status !== 'completed');

    // Show tasks even if overdue (with an "Overdue" indicator in the UI).
    return filter === 'all' ? all : withoutCompleted;
  }, [data, filter]);

  const hasError =
    !!data && (('error' in data) || ('success' in data && !data.success));
  const hasSuccess =
    !!data && ('success' in data) && data.success;

  function sendToAgent(prompt: string) {
    window.dispatchEvent(new CustomEvent('ethinos:quickprompt', { detail: prompt }));
  }

  async function setStatus(taskId: string, status: TaskStatus) {
    try {
      await fetch('/api/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId, status }),
      });
      await load();
    } catch {
      // ignore, UI will refresh on next load anyway
    }
  }

  return (
    <>
      <style>{`
        .ts-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .ts-tabs {
          display: inline-flex;
          gap: 6px;
          padding: 3px;
          border: 1px solid #E5E7EB;
          border-radius: 999px;
          background: #FFF;
        }
        .ts-tab {
          font-size: 11px;
          padding: 5px 10px;
          border-radius: 999px;
          border: none;
          cursor: pointer;
          font-weight: 700;
          background: transparent;
          color: #6B7280;
        }
        .ts-tab.active {
          background: #111827;
          color: #F9FAFB;
        }
        .ts-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .ts-item {
          border: 1px solid #F0EEE9;
          border-radius: 12px;
          padding: 8px;
          background: #FFF;
        }
        .ts-title {
          font-size: 11px;
          font-weight: 800;
          color: #111827;
          line-height: 1.25;
        }
        .ts-meta {
          font-size: 10px;
          color: #9CA3AF;
          margin-top: 3px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ts-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          margin-top: 6px;
        }
        .ts-chip {
          font-size: 10px;
          padding: 2px 7px;
          border-radius: 999px;
          border: 1px solid;
          font-weight: 800;
          white-space: nowrap;
        }

        .ts-overdue {
          background: #FEF2F2;
          border-color: #FECACA;
          color: #991B1B;
        }
        .ts-actions {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
          justify-content: flex-end;
        }
        .ts-btn {
          font-size: 10px;
          padding: 5px 8px;
          border-radius: 9px;
          border: 1px solid #E5E7EB;
          background: #FFF;
          color: #374151;
          cursor: pointer;
          font-weight: 800;
        }
        .ts-btn.primary {
          border-color: #BFDBFE;
          background: #EFF6FF;
          color: #1D4ED8;
        }

        /* Dark theme overrides */
        html[data-theme='dark'] .ts-tabs {
          background: rgba(17,24,39,0.45);
          border-color: rgba(148,163,184,0.18);
        }

        html[data-theme='dark'] .ts-tab { color: rgba(156,163,175,0.9); }
        html[data-theme='dark'] .ts-tab.active {
          background: rgba(17,24,39,0.85);
          color: #F9FAFB;
        }

        html[data-theme='dark'] .ts-item {
          background: rgba(17,24,39,0.55);
          border-color: rgba(148,163,184,0.18);
        }

        html[data-theme='dark'] .ts-title { color: #F9FAFB; }
        html[data-theme='dark'] .ts-meta { color: rgba(156,163,175,0.92); }

        html[data-theme='dark'] .ts-btn {
          background: rgba(17,24,39,0.35);
          border-color: rgba(148,163,184,0.18);
          color: rgba(229,231,235,0.95);
        }

        html[data-theme='dark'] .ts-btn.primary {
          border-color: rgba(191,219,254,0.35);
          background: rgba(37,99,235,0.22);
          color: #BFDBFE;
        }
      `}</style>

      <div className="section-label">
        <span>My Team Tasks</span>
        <button
          onClick={load}
          style={{
            fontSize: 11,
            border: 'none',
            background: 'transparent',
            color: 'inherit',
            cursor: 'pointer',
            textDecoration: 'underline',
          }}
        >
          Refresh
        </button>
      </div>

      <div className="ts-top" style={{ marginBottom: 8 }}>
        <div className="ts-tabs">
          <button className={`ts-tab ${filter === 'active' ? 'active' : ''}`} onClick={() => setFilter('active')}>
            Active
          </button>
          <button className={`ts-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
            All
          </button>
        </div>
      </div>

      {loading && !data && <p style={{ fontSize: 12, color: '#CCC' }}>Loading…</p>}
      {data && 'error' in data && <p style={{ fontSize: 12, color: '#CCC' }}>{data.error}</p>}
      {data && 'success' in data && !data.success && <p style={{ fontSize: 12, color: '#CCC' }}>{data.error}</p>}

      <div className="ts-list">
        {hasError ? (
          <div style={{ fontSize: 12, color: '#CCC' }}>Tasks are unavailable due to an error.</div>
        ) : hasSuccess && tasks.length === 0 ? (
          <div style={{ fontSize: 12, color: '#CCC' }}>No tasks yet.</div>
        ) : !data ? (
          <div style={{ fontSize: 12, color: '#CCC' }}>Loading…</div>
        ) : (
          tasks.slice(0, 8).map(t => {
            const c = STATUS_COLOR[t.status];
            const due = formatDue(t.dueDate);
            const dueMs = t.dueDate ? new Date(t.dueDate).getTime() : undefined;
            const isOverdue = typeof dueMs === 'number' && !Number.isNaN(dueMs) && dueMs < Date.now() && t.status !== 'completed';
            const assignee = t.assignedTo ?? (t.assignedEmail ? t.assignedEmail.split('@')[0] : undefined);
            return (
              <div key={t.id} className="ts-item">
                <div className="ts-title">{t.title}</div>
                <div className="ts-meta">
                  {assignee ? `Assignee: ${assignee}` : 'Unassigned'}
                  {due ? ` · Due: ${due}` : ''}
                </div>

                <div className="ts-row">
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="ts-chip" style={{ background: c.bg, borderColor: c.border, color: c.text }}>
                      {STATUS_LABEL[t.status]}
                    </span>
                    {isOverdue && <span className="ts-chip ts-overdue">Overdue</span>}
                  </div>
                  <div className="ts-actions">
                    {t.status !== 'inProgress' && t.status !== 'completed' && (
                      <button className="ts-btn primary" onClick={() => setStatus(t.id, 'inProgress')}>
                        Start
                      </button>
                    )}
                    {t.status !== 'completed' && (
                      <button className="ts-btn" onClick={() => setStatus(t.id, 'completed')}>
                        Mark done
                      </button>
                    )}
                    {(t.assignedEmail || t.assignedTo) && (
                      <button
                        className="ts-btn"
                        onClick={() =>
                          sendToAgent(
                            `Teams follow-up: Send a short reminder about this task.\n` +
                              `TaskId: ${t.id}\n` +
                              `Assignee: ${t.assignedTo ?? ''}\n` +
                              `AssigneeEmail: ${t.assignedEmail ?? ''}\n` +
                              `DueDate: ${t.dueDate ?? ''}\n` +
                              `TaskTitle: ${t.title}\n` +
                              `Instruction: `
                          )
                        }
                      >
                        Send a follow up
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <button
        className="ts-btn primary"
        style={{ width: '100%', marginTop: 8 }}
        onClick={() => sendToAgent('Create a task for my team. Ask me for assignee and due date if missing.')}
      >
        + Create task
      </button>
    </>
  );
}

