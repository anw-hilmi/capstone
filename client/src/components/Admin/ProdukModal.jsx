import { useState, useEffect, useRef } from "react";
import { LuX, LuChevronDown, LuLightbulb } from "react-icons/lu";

const DEFAULT_TAKARAN_BY_SIZE = {
  Kecil: 100,
  Sedang: 150,
  Besar: 200,
};

const VALID_SIZES = ["Kecil", "Sedang", "Besar"];
const VALID_STATUSES = ["Aktif", "Nonaktif"];
const MAX_TAKARAN = 10_000;
const MIN_PRICE = 500;
const MAX_PRICE = 10_000_000;

const cleanText = (val) =>
  String(val || "")
    .trim()
    .replace(/\s+/g, " ");

const normalizeOption = (list, val, fallback) =>
  list.find(
    (item) =>
      item.toLowerCase() ===
      String(val || "")
        .trim()
        .toLowerCase(),
  ) || fallback;

export default function ProdukModal({
  isOpen,
  initialProduct = null,
  existingProducts = [],
  onClose,
  onSave,
}) {
  const isEdit = Boolean(initialProduct?.id);
  const [form, setForm] = useState({
    name: "",
    size: "Sedang",
    takaranGram: "150",
    price: "",
    status: "Aktif",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef(null);
  const submitLock = useRef(false);

  const previewTakaran = Number(form.takaranGram) || 0;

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

    setForm(
      isEdit
        ? {
            name: initialProduct.name || "",
            size: normalizeOption(VALID_SIZES, initialProduct.size, "Sedang"),
            takaranGram: String(initialProduct.takaranGram ?? 150),
            price:
              initialProduct.price != null ? String(initialProduct.price) : "",
            status: normalizeOption(
              VALID_STATUSES,
              initialProduct.status,
              "Aktif",
            ),
          }
        : {
            name: "",
            size: "Sedang",
            takaranGram: "150",
            price: "",
            status: "Aktif",
          },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, initialProduct?.id]);

  const updateField = (field, value) => {
    if (error) setError("");
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSizeChange = (newSize) => {
    const safeSize = normalizeOption(VALID_SIZES, newSize, "Sedang");
    updateField("size", safeSize);
    setForm((prev) => ({
      ...prev,
      size: safeSize,
      takaranGram: String(
        DEFAULT_TAKARAN_BY_SIZE[safeSize] ?? prev.takaranGram,
      ),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitLock.current || isSubmitting) return;

    const cleanName = cleanText(form.name);
    if (!cleanName) {
      setError("Nama menu wajib diisi.");
      return;
    }
    if (cleanName.length < 2 || !/[a-zA-Z]/.test(cleanName)) {
      setError("Nama menu minimal 2 karakter dan harus mengandung huruf.");
      return;
    }
    if (cleanName.length > 100) {
      setError("Nama menu maksimal 100 karakter.");
      return;
    }

    const rawTakaran = String(form.takaranGram ?? "").trim();
    if (!rawTakaran) {
      setError("Takaran cincau wajib diisi.");
      return;
    }
    const numericTakaran = Number(rawTakaran);
    if (!/^\d+$/.test(rawTakaran) || numericTakaran <= 0) {
      setError("Takaran cincau harus lebih dari 0 gram.");
      return;
    }
    if (numericTakaran > MAX_TAKARAN) {
      setError("Takaran cincau maksimal 10.000 gr.");
      return;
    }

    const rawPrice = String(form.price ?? "").trim();
    if (!rawPrice) {
      setError("Harga jual wajib diisi.");
      return;
    }
    const numericPrice = Number(rawPrice);
    if (!/^\d+$/.test(rawPrice) || numericPrice < MIN_PRICE) {
      setError("Harga jual minimal Rp 500.");
      return;
    }
    if (numericPrice > MAX_PRICE) {
      setError("Harga jual maksimal Rp 10.000.000.");
      return;
    }

    const isDuplicate = existingProducts.some(
      (item) =>
        item.id !== initialProduct?.id &&
        cleanText(item.name).toLowerCase() === cleanName.toLowerCase() &&
        normalizeOption(VALID_SIZES, item.size, "Sedang") === form.size,
    );
    if (isDuplicate) {
      setError(`Menu "${cleanName}" ukuran ${form.size} sudah ada.`);
      return;
    }

    if (isEdit) {
      const isUnchanged =
        cleanName === cleanText(initialProduct.name) &&
        form.size ===
          normalizeOption(VALID_SIZES, initialProduct.size, "Sedang") &&
        numericTakaran === Number(initialProduct.takaranGram ?? 150) &&
        numericPrice === Number(initialProduct.price) &&
        form.status ===
          normalizeOption(VALID_STATUSES, initialProduct.status, "Aktif");

      if (isUnchanged) {
        onClose();
        return;
      }
    }

    submitLock.current = true;
    setIsSubmitting(true);

    try {
      const saveError = await onSave({
        id: initialProduct?.id ?? null,
        name: cleanName,
        size: form.size,
        takaranGram: numericTakaran,
        price: numericPrice,
        status: form.status,
      });
      if (saveError) setError(String(saveError));
    } catch (err) {
      setError(err?.message || "Gagal menyimpan data menu.");
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="produk-modal-title"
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
                id="produk-modal-title"
                className="text-base font-bold text-slate-900"
              >
                {isEdit
                  ? "Ubah Menu, Harga & Takaran"
                  : "Tambah Menu Minuman Baru"}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isEdit
                  ? `Atur harga kasir dan takaran cincau untuk ${initialProduct.id}.`
                  : "Menu baru dan takaran cincaunya otomatis terhubung ke Kasir."}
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

            <div>
              <label
                htmlFor="nama-produk-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nama Menu
              </label>
              <input
                id="nama-produk-input"
                type="text"
                maxLength={100}
                autoFocus
                disabled={isSubmitting}
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
                placeholder="Contoh: Es Cincau Matcha"
                className="w-full text-xs font-medium text-slate-800 placeholder-slate-400 bg-white border border-border-main rounded-lg py-2.5 px-3 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="ukuran-menu-select"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Ukuran Cup / Botol
                </label>
                <div className="relative">
                  <select
                    id="ukuran-menu-select"
                    disabled={isSubmitting}
                    value={form.size}
                    onChange={(e) => handleSizeChange(e.target.value)}
                    className="w-full text-xs font-medium text-slate-800 bg-white border border-border-main rounded-lg py-2.5 pl-3 pr-9 appearance-none focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted cursor-pointer"
                  >
                    <option value="Kecil">Kecil</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Besar">Besar</option>
                  </select>
                  <LuChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label
                  htmlFor="takaran-gram-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Takaran Cincau (gr)
                </label>
                <input
                  id="takaran-gram-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={5}
                  disabled={isSubmitting}
                  value={form.takaranGram}
                  onChange={(e) =>
                    updateField(
                      "takaranGram",
                      e.target.value.replace(/\D/g, ""),
                    )
                  }
                  className="w-full text-xs font-bold text-slate-800 bg-white border border-border-main rounded-lg py-2.5 px-3 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="harga-jual-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Harga Jual (Rp)
                </label>
                <input
                  id="harga-jual-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  disabled={isSubmitting}
                  value={form.price}
                  onChange={(e) =>
                    updateField("price", e.target.value.replace(/\D/g, ""))
                  }
                  placeholder="Contoh: 13000"
                  className="w-full text-xs font-bold text-slate-800 placeholder-slate-400 bg-white border border-border-main rounded-lg py-2.5 px-3 focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
                />
              </div>

              <div>
                <label
                  htmlFor="status-menu-select"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Status Menu
                </label>
                <div className="relative">
                  <select
                    id="status-menu-select"
                    disabled={isSubmitting}
                    value={form.status}
                    onChange={(e) => updateField("status", e.target.value)}
                    className="w-full text-xs font-medium text-slate-800 bg-white border border-border-main rounded-lg py-2.5 pl-3 pr-9 appearance-none focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted cursor-pointer"
                  >
                    <option value="Aktif">Aktif (Tampil di Kasir)</option>
                    <option value="Nonaktif">Nonaktif (Sembunyikan)</option>
                  </select>
                  <LuChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>

            {!isEdit && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-badge-tunai-bg/60 border border-emerald-200 text-xs text-slate-700">
                <LuLightbulb className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" />
                <span>
                  Setiap 1 porsi menu ini terjual di Kasir, stok cincau utama
                  otomatis berkurang <strong>{previewTakaran} gr</strong> dari
                  sisa stok terlama.
                </span>
              </div>
            )}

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
                {isSubmitting
                  ? "Menyimpan..."
                  : isEdit
                    ? "Simpan Perubahan"
                    : "Simpan Menu"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </dialog>
  );
}
