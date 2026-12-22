import { useEffect, useState } from 'react';
import { ActionIcon } from './icons';

interface ToastItem {
  id: number;
  message: string;
  leaving?: boolean;
}

/** Fire a toast from anywhere: showToast('Workflow saved'). */
export function showToast(message: string) {
  window.dispatchEvent(
    new CustomEvent('kavach:toast', { detail: { message } }),
  );
}

/** Glass toast host — mount once in App. */
export function ToastHost() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const message = (e as CustomEvent<{ message: string }>).detail?.message;
      if (!message) return;
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-2), { id, message }]);
      window.setTimeout(() => {
        setToasts((prev) =>
          prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)),
        );
      }, 3400);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3750);
    };
    window.addEventListener('kavach:toast', onToast);
    return () => window.removeEventListener('kavach:toast', onToast);
  }, []);

  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-6 left-1/2 z-[70] flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2.5 px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`glass-panel flex max-w-full items-center gap-3 rounded-full py-2.5 pl-3 pr-5 text-sm font-bold text-neutral-50 ${
            toast.leaving ? 'kavach-toast-leaving' : 'kavach-toast'
          }`}
        >
          <span className="relative z-[1] grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-500 text-[#04150e]">
            <ActionIcon name="check" className="h-4 w-4" />
          </span>
          <span className="relative z-[1] truncate">{toast.message}</span>
        </div>
      ))}
    </div>
  );
}
