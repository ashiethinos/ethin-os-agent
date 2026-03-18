'use client';

type QuickPromptButtonProps = {
  className?: string;
  prompt: string;
  children: React.ReactNode;
};

export default function QuickPromptButton({ className, prompt, children }: QuickPromptButtonProps) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        window.dispatchEvent(new CustomEvent('ethinos:quickprompt', { detail: prompt }));
      }}
    >
      {children}
    </button>
  );
}

