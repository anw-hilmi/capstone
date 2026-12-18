import { useState, useEffect, useRef } from "react";
import { LuX } from "react-icons/lu";

const MAX_QTY = 1_000_000;
const MAX_EXP_DAYS = 365;

const formatGram = (val) =>
  `${new Intl.NumberFormat("id-ID").format(Number(val) || 0)} gr`;

const getLocalDateStr = (offsetDays = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const isValidDateString = (dateStr) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [year, month, day] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

export default function TambahStokModal({
  isOpen,
  totalValidGram = 0,
  defaultExpDate = "",
  onClose,
  onSave,
}) {
  const [form, setForm] = useState({
    qty: "",
    exp: "",
    note: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef(null);
  const submitLock = useRef(false);

  const todayStr = getLocalDateStr();
  const maxExpStr = getLocalDateStr(MAX_EXP_DAYS);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (isOpen && dialog && !dialog.open) dialog.showModal();
    if (!isOpen && dialog?.open) dialog.close();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    submitLock.current = false;
    setIsSubmitting(false);
    setError("");
    setForm({
      qty: "",
      exp: String(defaultExpDate || "").slice(0, 10),
      note: "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const updateField = (field, value) => {
    if (error) setError("");
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLock.current || isSubmitting) return;

    const rawQty = String(form.qty ?? "").trim();
    if (!rawQty) {
      setError("Jumlah cincau masuk wajib diisi.");
      return;
    }

    const qtyNum = Number(rawQty);
    if (!/^\d+$/.test(rawQty) || qtyNum <= 0) {
      setError("Jumlah cincau masuk harus lebih dari 0 gram.");
      return;
    }
    if (qtyNum > MAX_QTY) {
      setError("Jumlah cincau masuk maksimal 1.000.000 gr.");
      return;
    }

    const cleanExp = String(form.exp || "").trim();
    if (!cleanExp) {
      setError("Tanggal kedaluwarsa wajib diisi.");
      return;
    }
    if (!isValidDateString(cleanExp)) {
      setError("Format tanggal kedaluwarsa tidak valid.");
      return;
    }
    if (cleanExp < todayStr) {
      setError("Tanggal kedaluwarsa tidak boleh lebih awal dari hari ini.");
      return;
    }
    if (cleanExp > maxExpStr) {
      setError("Tanggal kedaluwarsa maksimal 1 tahun dari hari ini.");
      return;
    }

    submitLock.current = true;
    setIsSubmitting(true);

    try {
      const saveError = await onSave({
        qty: qtyNum,
        exp: cleanExp,
        note: form.note.trim().slice(0, 255),
      });
      if (saveError) setError(String(saveError));
    } catch (err) {
      setError(err?.message || "Gagal menyimpan stok baru.");
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="tambah-stok-title"
      className="fixed inset-0 m-0 h-full w-full max-h-none max-w-none border-0 bg-transparent p-4 text-slate-800 backdrop:bg-slate-900/50 backdrop:backdrop-blur-[2px]"
      onCancel={(e) => {
        e.preventDefault();
        if (!submitLock.current) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitLock.current) onClose();
      }}
    >
      <div className="flex min-h-full items-center justify-center">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-120 max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:p-7 relative border border-border-main">
          <div className="flex items-start justify-between gap-3 pb-4">
            <div>
              <h3
                id="tambah-stok-title"
                className="text-base font-bold text-slate-900"
              >
                Tambah Stok Cincau Baru
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Stok layak jual saat ini:{" "}
                <strong className="text-brand-primary">
                  {formatGram(totalValidGram)}
                </strong>
                . Stok baru dicatat terpisah dari sisa kemarin.
              </p>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              aria-label="Tutup Dialog"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 p-1 rounded-full hover:bg-surface-muted transition cursor-pointer disabled:opacity-50"
            >
              <LuX className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4 pt-1">
            {error && (
              <p
                role="alert"
                className="p-3 rounded-xl bg-badge-warning-bg border border-amber-200 text-xs font-semibold text-badge-warning-text"
              >
                {error}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="jumlah-gram-masuk"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Jumlah Cincau Masuk (gr)
                </label>
                <input
                  id="jumlah-gram-masuk"
                  type="text"
                  inputMode="numeric"
                  maxLength={7}
                  autoFocus
                  disabled={isSubmitting}
                  value={form.qty}
                  onChange={(e) =>
                    updateField("qty", e.target.value.replace(/\D/g, ""))
                  }
                  className="w-full text-xs font-bold text-slate-800 bg-white border border-border-main rounded-lg py-2.5 px-3 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
                />
              </div>

              <div>
                <label
                  htmlFor="tgl-exp-baru"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Tgl Kedaluwarsa
                </label>
                <input
                  id="tgl-exp-baru"
                  type="date"
                  min={todayStr}
                  max={maxExpStr}
                  disabled={isSubmitting}
                  value={form.exp}
                  onChange={(e) => updateField("exp", e.target.value)}
                  className="w-full text-xs font-medium text-slate-800 bg-white border border-border-main rounded-lg py-2.5 px-3 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="catatan-stok-masuk"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Catatan (Opsional)
              </label>
              <input
                id="catatan-stok-masuk"
                type="text"
                maxLength={255}
                disabled={isSubmitting}
                value={form.note}
                onChange={(e) => updateField("note", e.target.value)}
                placeholder="Contoh: Produksi pagi / kiriman supplier"
                className="w-full text-xs text-slate-700 placeholder-slate-400 bg-white border border-border-main rounded-lg py-2.5 px-3 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-4">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-5 py-2 text-xs font-semibold text-slate-700 bg-white border border-border-main rounded-lg hover:bg-surface-card transition cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 text-xs font-bold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition shadow-2xs cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? "Menyimpan..." : "Simpan Stok"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </dialog>
  );
}
