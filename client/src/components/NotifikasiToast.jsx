import { LuCircleCheck, LuCircleAlert, LuX } from "react-icons/lu";

export default function NotifikasiToast({ toasts = [], onDismiss }) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] sm:w-full pointer-events-none"
    >
      {toasts.map((toast) => {
        const isError = toast.type === "error";

        return (
          <div
            key={toast.id}
            role={isError ? "alert" : "status"}
            className={`pointer-events-auto flex items-start justify-between gap-3 px-4 py-3 rounded-xl shadow-lg border text-xs sm:text-sm font-semibold transition-all ${
              isError
                ? "bg-danger-bg text-danger-text border-danger-border"
                : "bg-white text-slate-900 border-brand-mint-border border-l-4 border-l-brand-primary"
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {isError ? (
                <LuCircleAlert className="w-4 h-4 text-danger-primary shrink-0 mt-0.5" />
              ) : (
                <LuCircleCheck className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" />
              )}
              <span className="leading-snug wrap-break-word">
                {toast.message}
              </span>
            </div>

            {onDismiss && (
              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={() => onDismiss(toast.id)}
                className="text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer shrink-0"
              >
                <LuX className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
