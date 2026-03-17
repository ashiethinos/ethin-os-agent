'use client';

export default function QuickActionButton({
  label,
  prompt,
}: {
  label: string;
  prompt: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        window.dispatchEvent(new CustomEvent('ethinos:quickprompt', { detail: prompt }));
      }}
      className="w-full text-left text-xs px-3 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-colors"
    >
      {label}
    </button>
  );
}

