import { Check, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'success' | 'info' | 'error';
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const isError = toast.tone === 'error';
        const isInfo = toast.tone === 'info';
        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center justify-between gap-3 bg-white dark:bg-[#151B25] border border-[#E8ECF2] dark:border-[#252E3D] rounded-2xl px-4 py-3 shadow-lg dark:shadow-[0_12px_30px_-8px_rgba(0,0,0,0.6)] text-sm text-[#151923] dark:text-[#F1F5F9]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                  isError
                    ? 'bg-[#FEF3F2] dark:bg-[#F04438]/15 text-[#D92D20] dark:text-[#F97066]'
                    : isInfo
                    ? 'bg-[#F1F4F9] dark:bg-[#1E2633] text-[#5C6475] dark:text-[#A3B0C2]'
                    : 'bg-[#ECFDF3] dark:bg-[#12B76A]/15 text-[#12B76A]'
                }`}
              >
                {isInfo ? <Info className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
              </span>
              <span className="truncate font-medium">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="text-[#8C95A6] dark:text-[#7B879B] hover:text-[#151923] dark:hover:text-[#F1F5F9] p-1 rounded transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
