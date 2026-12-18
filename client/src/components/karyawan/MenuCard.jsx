import { LuPlus, LuCheck } from "react-icons/lu";

const formatRupiah = (amount) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(Number(amount) || 0);

const formatGram = (amount) =>
  `${new Intl.NumberFormat("id-ID").format(Math.max(0, Number(amount) || 0))} gr`;

const SIZE_LABELS = {
  SMALL: "Kecil",
  MEDIUM: "Sedang",
  LARGE: "Besar",
};

function formatSizeLabel(size) {
  if (!size || size === "-") return "";
  return SIZE_LABELS[String(size).toUpperCase()] || size;
}

function getNameFontClass(name = "") {
  const length = name.trim().length;
  if (length <= 12) return "text-xs sm:text-sm leading-snug";
  if (length <= 20) return "text-[11px] sm:text-xs leading-snug";
  return "text-[10px] sm:text-[11px] leading-tight";
}

export default function MenuCard({
  product,
  isSelected = false,
  isOutOfStock = false,
  onSelect,
}) {
  if (!product) return null;

  const isDisabled = isSelected;
  const sizeText = formatSizeLabel(product.size);
  const hasSize = Boolean(sizeText);
  const sizeAriaLabel = hasSize ? ` (${sizeText})` : "";
  const nameFontClass = getNameFontClass(product.name);

  return (
    <button
      type="button"
      disabled={isDisabled}
      aria-label={
        isSelected
          ? `${product.name}${sizeAriaLabel} sudah terpilih`
          : `Tambah ${product.name}${sizeAriaLabel} - ${formatRupiah(product.price)}${isOutOfStock ? " (stok cincau 0 gr)" : ""}`
      }
      onClick={() => !isDisabled && onSelect?.(product)}
      className={`w-36 h-40 min-w-36 max-w-36 min-h-40 max-h-40 sm:w-40 sm:h-44 sm:min-w-40 sm:max-w-40 sm:min-h-44 sm:max-h-44 shrink-0 snap-start rounded-xl border overflow-hidden flex flex-col justify-between text-left select-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
        isSelected
          ? "border-brand-primary ring-1 ring-brand-primary cursor-default"
          : "border-border-main bg-white hover:border-brand-primary cursor-pointer"
      }`}
    >
      {/* Area Atas: Takaran, Ukuran, Harga & Tombol Pilih */}
      <div
        className={`flex-1 w-full p-2.5 sm:p-3 flex flex-col justify-between min-h-0 overflow-hidden transition-colors ${
          isSelected ? "bg-brand-mint/35" : "bg-white hover:bg-brand-mint/10"
        }`}
      >
        <div className="flex items-center justify-between gap-1 min-w-0">
          <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 truncate">
            {formatGram(product.takaranGram)} cincau
          </span>
          {hasSize && (
            <span className="px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-bold bg-surface-muted text-slate-600 shrink-0">
              {sizeText}
            </span>
          )}
        </div>

        <div className="flex flex-col items-start gap-2 w-full min-w-0">
          <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
            <span className="text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums whitespace-nowrap leading-none">
              {formatRupiah(product.price)}
            </span>
            {isOutOfStock && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-badge-warning-bg text-badge-warning-text whitespace-nowrap shrink-0">
                Stok 0
              </span>
            )}
          </div>

          {isSelected ? (
            <span
              aria-hidden="true"
              className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 shrink-0 bg-brand-primary text-white text-[10px] sm:text-[11px] font-bold whitespace-nowrap shadow-2xs"
            >
              <LuCheck className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
              <span>Dipilih</span>
            </span>
          ) : (
            <span
              aria-hidden="true"
              className="h-7 sm:h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 shrink-0 text-[10px] sm:text-[11px] font-bold whitespace-nowrap transition-colors bg-brand-mint text-brand-primary"
            >
              <LuPlus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 stroke-[2.5]" />
              <span>Pilih</span>
            </span>
          )}
        </div>
      </div>

      {/* Blok Label Bawah: Nama Menu */}
      <div
        className={`h-11 sm:h-12 w-full px-2.5 flex items-center justify-center text-center shrink-0 overflow-hidden transition-colors ${
          isSelected ? "bg-brand-primary text-white" : "bg-brand-cta text-white"
        }`}
      >
        <span
          title={product.name}
          className={`font-bold line-clamp-2 w-full wrap-break-word ${nameFontClass}`}
        >
          {product.name}
        </span>
      </div>
    </button>
  );
}
