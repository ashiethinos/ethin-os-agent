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
          gap: 10px;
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
          gap: 10px;
        }
        .ts-item {
          border: 1px solid #F0EEE9;
          border-radius: 12px;
          padding: 10px;
          background: #FFF;
        }
        .ts-title {
          font-size: 12px;
          font-weight: 800;
          color: #111827;
          line-height: 1.35;
        }
        .ts-meta {
          font-size: 11px;
          color: #9CA3AF;
          margin-top: 4px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ts-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          margin-top: 8px;
        }
        .ts-chip {
          font-size: 10px;
          padding: 3px 8px;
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
          gap: 8px;
          flex-wrap: wrap;
          justify-content: flex-end;
        }
        .ts-btn {
          font-size: 11px;
          padding: 6px 10px;
          border-radius: 10px;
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
      `}</style>

      <div className="section-label">
        <span>My Team Tasks</span>
        <button
          onClick={load}
          style={{
            fontSize: 11,
            border: 'none',
            background: 'transparent',
            color: '#AAA',
            cursor: 'pointer',
            textDecoration: 'underline',
          }}
        >
          Refresh
        </button>
      </div>

      <div className="ts-top" style={{ marginBottom: 10 }}>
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
        style={{ width: '100%', marginTop: 10 }}
        onClick={() => sendToAgent('Create a task for my team. Ask me for assignee and due date if missing.')}
      >
        + Create task
      </button>
    </>
  );
}

