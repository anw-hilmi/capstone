import { useEffect, useId, useRef } from "react";
import { LuExternalLink, LuLayoutDashboard, LuX } from "react-icons/lu";

const DEFAULT_DASHBOARD_URL =
  "https://capcin-asweger-dashboard-model.streamlit.app/";

function isPointerOutsideDialog(event, dialog) {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

export default function DashboardStreamlitModal({
  isOpen,
  onClose,
  url = DEFAULT_DASHBOARD_URL,
}) {
  const dialogRef = useRef(null);
  const primaryActionRef = useRef(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    primaryActionRef.current?.setAttribute("autofocus", "");
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const handlePointerDown = (event) => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    pressedOutsideRef.current = isPointerOutsideDialog(event, dialog);
  };

  const handlePointerUp = (event) => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    if (pressedOutsideRef.current && isPointerOutsideDialog(event, dialog)) {
      dialog.close();
    }
    pressedOutsideRef.current = false;
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={() => {
        if (isOpen) onClose();
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className="m-auto w-[min(calc(100%-2rem),28rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-border-main bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-900/50 backdrop:backdrop-blur-[2px]"
    >
      <div className="p-6 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-badge-tunai-bg text-brand-primary">
              <LuLayoutDashboard className="h-5 w-5" />
            </div>
            <div>
              <h1 id={titleId} className="text-base font-bold text-slate-900">
                Dashboard Penjualan &amp; Prediksi Stok
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                Web Dashboard Interaktif • Capcin Asweger
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Tutup dialog"
            onClick={onClose}
            className="rounded-full p-1 text-slate-400 transition hover:bg-surface-muted hover:text-slate-700 cursor-pointer"
          >
            <LuX className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>

        <div id={descId} className="space-y-3">
          <p className="text-xs sm:text-sm leading-relaxed text-slate-600">
            Buka web dashboard analitik untuk melihat grafik penjualan historis,
            evaluasi model, dan detail prediksi kebutuhan stok cincau di tab
            baru.
          </p>

          <div className="rounded-xl border border-border-main bg-surface-card px-3.5 py-2.5">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Tautan Dashboard
            </span>
            <span className="mt-1 block break-all text-xs font-medium text-brand-primary">
              {url}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border-main bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-surface-card-hover cursor-pointer"
          >
            Batal
          </button>
          <a
            ref={primaryActionRef}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-cta px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-brand-cta-hover"
          >
            <span>Buka Dashboard</span>
            <LuExternalLink className="h-3.5 w-3.5 shrink-0" />
          </a>
        </div>
      </div>
    </dialog>
  );
}
