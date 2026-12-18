import { useState, useEffect, useRef } from "react";
import { LuX } from "react-icons/lu";

const MAX_QTY = 1_000_000;

const formatGram = (val) =>
  `${new Intl.NumberFormat("id-ID").format(Number(val) || 0)} gr`;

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

export default function EditStokModal({
  isOpen,
  stockItem = null,
  onClose,
  onSave,
}) {
  const [form, setForm] = useState({
    remainingQty: "",
    expDate: "",
    note: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef(null);
  const submitLock = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (isOpen && dialog && !dialog.open) dialog.showModal();
    if (!isOpen && dialog?.open) dialog.close();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !stockItem) return;
    submitLock.current = false;
    setIsSubmitting(false);
    setError("");
    setForm({
      remainingQty: String(stockItem.remainingQty ?? ""),
      expDate: String(stockItem.expDate || "").slice(0, 10),
      note: stockItem.note || "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, stockItem?.id]);

  const updateField = (field, value) => {
    if (error) setError("");
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!stockItem?.id || submitLock.current || isSubmitting) return;

    const rawQty = String(form.remainingQty ?? "").trim();
    if (!rawQty) {
      setError("Sisa cincau wajib diisi.");
      return;
    }

    const qtyNum = Number(rawQty);
    if (!/^\d+$/.test(rawQty) || qtyNum < 0) {
      setError("Sisa cincau tidak boleh kurang dari 0 gr.");
      return;
    }
    if (qtyNum > MAX_QTY) {
      setError("Sisa cincau maksimal 1.000.000 gr.");
      return;
    }

    const cleanExpDate = String(form.expDate || "").trim();
    if (!cleanExpDate) {
      setError("Tanggal kedaluwarsa wajib diisi.");
      return;
    }
    if (!isValidDateString(cleanExpDate)) {
      setError("Format tanggal kedaluwarsa tidak valid.");
      return;
    }

    const rawMinDate = String(
      stockItem.entryDate || stockItem.createdAt || "",
    ).slice(0, 10);
    if (isValidDateString(rawMinDate) && cleanExpDate < rawMinDate) {
      setError(
        "Tanggal kedaluwarsa tidak boleh lebih awal dari tanggal masuk.",
      );
      return;
    }

    const cleanNote = form.note.trim().slice(0, 255);
    const initialExpDate = String(stockItem.expDate || "").slice(0, 10);
    const isUnchanged =
      qtyNum === Number(stockItem.remainingQty) &&
      cleanExpDate === initialExpDate &&
      cleanNote === (stockItem.note || "").trim();

    if (isUnchanged) {
      onClose();
      return;
    }

    submitLock.current = true;
    setIsSubmitting(true);

    try {
      const saveError = await onSave({
        stockId: stockItem.id,
        remainingQty: qtyNum,
        expDate: cleanExpDate,
        note: cleanNote,
      });
      if (saveError) setError(String(saveError));
    } catch (err) {
      setError(err?.message || "Gagal menyimpan perubahan stok.");
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="edit-stok-title"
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
                id="edit-stok-title"
                className="text-base font-bold text-slate-900"
              >
                Edit Stok Cincau
              </h3>
              {stockItem && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Masuk: <strong>{stockItem.relativeDay}</strong> • Sisa saat
                  ini: <strong>{formatGram(stockItem.remainingQty)}</strong>
                </p>
              )}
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
                className="p-3 rounded-xl bg-badge-warning-bg border border-badge-warning-border text-xs font-semibold text-badge-warning-text"
              >
                {error}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="edit-qty-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Sisa Cincau (gr)
                </label>
                <input
                  id="edit-qty-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={7}
                  autoFocus
                  disabled={isSubmitting}
                  value={form.remainingQty}
                  onChange={(e) =>
                    updateField(
                      "remainingQty",
                      e.target.value.replace(/\D/g, ""),
                    )
                  }
                  className="w-full text-xs font-bold text-slate-800 bg-white border border-border-main rounded-lg py-2.5 px-3 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-exp-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Tgl Kedaluwarsa
                </label>
                <input
                  id="edit-exp-input"
                  type="date"
                  disabled={isSubmitting}
                  value={form.expDate}
                  onChange={(e) => updateField("expDate", e.target.value)}
                  className="w-full text-xs font-medium text-slate-800 bg-white border border-border-main rounded-lg py-2.5 px-3 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-note-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Catatan (Opsional)
              </label>
              <input
                id="edit-note-input"
                type="text"
                maxLength={255}
                disabled={isSubmitting}
                value={form.note}
                onChange={(e) => updateField("note", e.target.value)}
                placeholder="Contoh: Kiriman cincau segar pagi"
                className="w-full text-xs text-slate-700 placeholder-slate-400 bg-white border border-border-main rounded-lg py-2.5 px-3 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-4">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-5 py-2 text-xs font-semibold text-slate-700 bg-white border border-border-main rounded-lg hover:bg-surface-card-hover transition cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 text-xs font-bold text-white bg-brand-primary hover:bg-brand-primary-hover rounded-lg transition shadow-2xs cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </dialog>
  );
}
