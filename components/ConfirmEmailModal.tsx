'use client';

import { useState } from 'react';

interface PendingEmail {
  to: string;
  subject: string;
  body: string;
}

interface Props {
  email: PendingEmail;
  onConfirm: (edited: PendingEmail) => void;
  onCancel: () => void;
}

export default function ConfirmEmailModal({ email, onConfirm, onCancel }: Props) {
  const [to, setTo] = useState(email.to);
  const [subject, setSubject] = useState(email.subject);
  const [body, setBody] = useState(email.body);
  const [isEditing, setIsEditing] = useState(false);

  return (
    // Backdrop
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">

        {/* Modal Header */}
        <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100">
          <div className="w-9 h-9 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-lg">
            📧
          </div>
          <div>
            <p className="text-sm font-medium text-gray-900">Review before sending</p>
            <p className="text-xs text-gray-400">EthinOS needs your approval to send this email</p>
          </div>
        </div>

        {/* Email Preview / Edit */}
        <div className="px-6 py-4 space-y-3">

          {/* To */}
          <div>
            <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">To</label>
            {isEditing ? (
              <input
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="mt-1 w-full text-sm px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:border-blue-400 bg-gray-50"
              />
            ) : (
              <p className="mt-1 text-sm text-gray-800 bg-gray-50 px-3 py-2 rounded-lg">{to}</p>
            )}
          </div>

          {/* Subject */}
          <div>
            <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Subject</label>
            {isEditing ? (
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="mt-1 w-full text-sm px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:border-blue-400 bg-gray-50"
              />
            ) : (
              <p className="mt-1 text-sm text-gray-800 bg-gray-50 px-3 py-2 rounded-lg">{subject}</p>
            )}
          </div>

          {/* Body */}
          <div>
            <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Message</label>
            {isEditing ? (
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={6}
                className="mt-1 w-full text-sm px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:border-blue-400 bg-gray-50 resize-none"
              />
            ) : (
              <p className="mt-1 text-sm text-gray-800 bg-gray-50 px-3 py-2 rounded-lg whitespace-pre-wrap leading-relaxed min-h-[80px]">
                {body}
              </p>
            )}
          </div>

          {/* Edit toggle */}
          <button
            onClick={() => setIsEditing(!isEditing)}
            className="text-xs text-blue-600 hover:text-blue-700 underline"
          >
            {isEditing ? 'Preview email' : 'Edit email'}
          </button>
        </div>

        {/* Actions */}
        <div className="flex gap-3 px-6 py-4 bg-gray-50 border-t border-gray-100">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-white transition-colors font-medium"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm({ to, subject, body })}
            disabled={!to.trim() || !subject.trim() || !body.trim()}
            className="flex-1 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-gray-200 text-white text-sm font-medium transition-colors flex items-center justify-center gap-2"
          >
            <span>Send email</span>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </button>
        </div>

      </div>
    </div>
  );
}
