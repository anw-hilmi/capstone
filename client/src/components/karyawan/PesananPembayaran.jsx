import { useState, useMemo, useRef, useEffect } from "react";
import {
  LuPlus,
  LuMinus,
  LuBanknote,
  LuQrCode,
  LuShoppingBag,
} from "react-icons/lu";

const formatRupiah = (amount) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(Number(amount) || 0);

const formatGram = (amount) =>
  `${new Intl.NumberFormat("id-ID").format(Number(amount) || 0)} gr`;

const SIZE_LABELS = {
  SMALL: "Kecil",
  MEDIUM: "Sedang",
  LARGE: "Besar",
};

function formatSizeLabel(size) {
  if (!size || size === "-") return "";
  return SIZE_LABELS[String(size).toUpperCase()] || size;
}

const MAX_CASH_DIGITS = 9;
const MAX_CASH_AMOUNT = 100_000_000;

const QRIS_PLACEHOLDER_URL =
  "https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=CAPCINKU-OUTLET-UNAIR-QRIS";

export default function PesananPembayaran({
  cartDetails = [],
  cartUsedGram = 0,
  isSubmitting = false,
  onUpdateQty,
  onClearCart,
  onCheckout,
}) {
  const [paymentMethod, setPaymentMethod] = useState("Tunai");
  const [cashRaw, setCashRaw] = useState("");
  const [qrisLoadError, setQrisLoadError] = useState(false);

  const submitLock = useRef(false);
  const cashInputRef = useRef(null);

  useEffect(() => {
    if (cartDetails.length === 0) {
      setCashRaw("");
    }
  }, [cartDetails.length]);

  useEffect(() => {
    if (paymentMethod === "Tunai") {
      cashInputRef.current?.focus();
    }
  }, [paymentMethod]);

  const totalBill = useMemo(
    () =>
      cartDetails.reduce(
        (sum, item) => sum + (item.subtotal ?? item.price * item.qty),
        0,
      ),
    [cartDetails],
  );

  const totalQty = useMemo(
    () => cartDetails.reduce((sum, item) => sum + item.qty, 0),
    [cartDetails],
  );

  const cashNum = cashRaw ? Number(cashRaw) : 0;

  const displayCash =
    cashNum > 0 ? new Intl.NumberFormat("id-ID").format(cashNum) : "";

  const changeAmount =
    paymentMethod === "Tunai" ? Math.max(0, cashNum - totalBill) : 0;

  const isInsufficientCash =
    paymentMethod === "Tunai" && totalBill > 0 && cashNum < totalBill;

  const isSaveDisabled =
    cartDetails.length === 0 ||
    totalBill <= 0 ||
    isInsufficientCash ||
    isSubmitting;

  const handleSelectMethod = (method) => {
    if (isSubmitting) return;
    setPaymentMethod(method);
    if (method === "QRIS") setQrisLoadError(false);
  };

  const handleCashChange = (e) => {
    const digits = e.target.value
      .replace(/\D/g, "")
      .replace(/^0+/, "")
      .slice(0, MAX_CASH_DIGITS);
    if (Number(digits) > MAX_CASH_AMOUNT) return;
    setCashRaw(digits);
  };

  const handleAddTripleZero = () => {
    if (!cashRaw || cashNum === 0 || isSubmitting) return;
    const nextRaw = `${cashRaw}000`;
    if (nextRaw.length > MAX_CASH_DIGITS || Number(nextRaw) > MAX_CASH_AMOUNT) {
      return;
    }
    setCashRaw(nextRaw);
  };

  const handleUangPas = () => {
    if (totalBill <= 0 || isSubmitting) return;
    setCashRaw(String(Math.min(totalBill, MAX_CASH_AMOUNT)));
  };

  const handleClear = () => {
    if (isSubmitting) return;
    setCashRaw("");
    onClearCart?.();
  };

  const handleSave = () => {
    if (submitLock.current || isSaveDisabled) return;
    submitLock.current = true;

    Promise.resolve(
      onCheckout?.({
        items: cartDetails,
        totalBill,
        paymentMethod,
        cashReceived: paymentMethod === "Tunai" ? cashNum : totalBill,
      }),
    )
      .then((saved) => {
        if (saved) setCashRaw("");
      })
      .finally(() => {
        submitLock.current = false;
      });
  };

  const handleCashKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSave();
    }
  };

  return (
    <div className="bg-white rounded-2xl p-3 sm:p-4 border border-border-main shadow-2xs space-y-3 min-w-0">
      {/* Header Panel */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border-main">
        <div className="flex items-center gap-1.5 min-w-0">
          <LuShoppingBag className="w-4 h-4 text-brand-primary shrink-0" />
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            Pesanan &amp; Pembayaran
          </h2>
          {totalQty > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-mint text-brand-primary shrink-0">
              {totalQty} cup
            </span>
          )}
        </div>

        {cartDetails.length > 0 && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleClear}
            className="px-2 py-1 rounded-lg border border-danger-primary/30 text-[11px] font-bold text-danger-primary hover:bg-danger-primary/5 transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Kosongi
          </button>
        )}
      </div>

      {/* Daftar Item Keranjang */}
      <div className="space-y-2 max-h-60 sm:max-h-64 lg:max-h-56 overflow-y-auto pr-0.5">
        {cartDetails.length === 0 ? (
          <div className="py-5 px-3 rounded-xl bg-surface-card border border-dashed border-border-main text-center text-xs text-slate-400">
            Belum ada menu dipilih. Tekan (+) pada menu di kiri.
          </div>
        ) : (
          cartDetails.map((item) => {
            const sizeText = formatSizeLabel(item.size);
            const itemSubtotal = item.subtotal ?? item.price * item.qty;

            return (
              <div
                key={item.id}
                className="p-2.5 sm:px-3 sm:py-2.5 rounded-xl bg-surface-card border border-border-main flex flex-col gap-2 min-w-0"
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-[13px] font-bold text-slate-900 leading-snug break-words">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {formatRupiah(item.price)} • {item.takaranGram}gr
                      {sizeText ? ` • ${sizeText}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border-main/60">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      aria-label={`Kurangi jumlah ${item.name}`}
                      onClick={() => onUpdateQty?.(item.id, -1)}
                      className="w-7 h-7 rounded-lg bg-white border border-border-main hover:bg-surface-card-hover active:scale-95 flex items-center justify-center text-slate-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <LuMinus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs sm:text-[13px] font-extrabold text-slate-900 tabular-nums">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      aria-label={`Tambah jumlah ${item.name}`}
                      onClick={() => onUpdateQty?.(item.id, 1)}
                      className="w-7 h-7 rounded-lg bg-brand-mint hover:bg-brand-mint-hover active:scale-95 text-brand-primary flex items-center justify-center transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <LuPlus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <span className="text-xs sm:text-[13px] font-extrabold text-slate-900 tabular-nums text-right">
                    {formatRupiah(itemSubtotal)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Ringkasan Tagihan */}
      <div className="px-3 py-2 rounded-xl bg-surface-card border border-border-main flex items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-bold text-slate-700 block leading-none">
            Total Tagihan
          </span>
          <span className="text-[10px] text-slate-400 tabular-nums">
            Cincau: {formatGram(cartUsedGram)}
          </span>
        </div>
        <span className="text-lg sm:text-xl font-extrabold text-brand-primary tabular-nums">
          {formatRupiah(totalBill)}
        </span>
      </div>

      {/* Metode Pembayaran */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => handleSelectMethod("Tunai")}
          className={`py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            paymentMethod === "Tunai"
              ? "bg-badge-tunai-bg/60 text-brand-primary border-2 border-brand-primary"
              : "bg-white text-slate-700 border border-border-main hover:bg-surface-card-hover"
          }`}
        >
          <LuBanknote className="w-3.5 h-3.5 shrink-0" />
          <span>Tunai</span>
        </button>

        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => handleSelectMethod("QRIS")}
          className={`py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            paymentMethod === "QRIS"
              ? "bg-badge-qris-bg/60 text-badge-qris-text border-2 border-badge-qris-text"
              : "bg-white text-slate-700 border border-border-main hover:bg-surface-card-hover"
          }`}
        >
          <LuQrCode className="w-3.5 h-3.5 shrink-0" />
          <span>QRIS</span>
        </button>
      </div>

      {/* Form Tunai Ringkas */}
      {paymentMethod === "Tunai" && (
        <div className="p-3 rounded-xl bg-surface-card border border-border-main space-y-2">
          <label
            htmlFor="uang-diterima-input"
            className="block text-[11px] font-bold text-slate-700"
          >
            Uang Diterima
          </label>

          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
              Rp
            </span>
            <input
              ref={cashInputRef}
              id="uang-diterima-input"
              type="text"
              inputMode="numeric"
              disabled={isSubmitting}
              autoComplete="off"
              placeholder="0"
              value={displayCash}
              onChange={handleCashChange}
              onKeyDown={handleCashKeyDown}
              className="w-full pl-8 pr-3 py-2 text-right text-sm font-extrabold text-slate-900 bg-white border border-border-main rounded-lg tabular-nums focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleAddTripleZero}
              disabled={
                cashNum === 0 ||
                cashRaw.length + 3 > MAX_CASH_DIGITS ||
                cashNum * 1000 > MAX_CASH_AMOUNT ||
                isSubmitting
              }
              className="py-1.5 px-2.5 rounded-lg text-[11px] font-bold bg-white hover:bg-surface-card-hover border border-border-main text-slate-800 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              + .000
            </button>

            <button
              type="button"
              onClick={handleUangPas}
              disabled={totalBill <= 0 || isSubmitting}
              className="py-1.5 px-2.5 rounded-lg text-[11px] font-bold bg-brand-mint hover:bg-brand-mint-hover text-brand-primary transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Uang Pas
            </button>
          </div>

          <div className="pt-1.5 border-t border-border-main flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 font-medium">
              Kembalian
            </span>
            <span
              className={`text-xs sm:text-sm font-extrabold tabular-nums ${
                isInsufficientCash
                  ? "text-danger-primary"
                  : cashNum > 0
                    ? "text-brand-primary"
                    : "text-slate-900"
              }`}
            >
              {isInsufficientCash
                ? `Kurang ${formatRupiah(totalBill - cashNum)}`
                : formatRupiah(changeAmount)}
            </span>
          </div>
        </div>
      )}

      {/* Form QRIS Besar */}
      {paymentMethod === "QRIS" && (
        <div className="p-3.5 sm:p-4 rounded-xl bg-surface-card border border-border-main flex flex-col items-center text-center gap-3">
          <span className="inline-block px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-badge-qris-bg text-badge-qris-text">
            Scan QRIS Outlet
          </span>
          <div className="p-2.5 sm:p-3 bg-white rounded-xl border border-border-main shadow-2xs">
            {qrisLoadError ? (
              <div className="w-44 h-44 sm:w-52 sm:h-52 lg:w-56 lg:h-56 flex flex-col items-center justify-center gap-2 p-4 text-center bg-surface-muted rounded-lg">
                <LuQrCode className="w-8 h-8 text-slate-400" />
                <span className="text-xs font-bold text-slate-700">
                  Kode QR tidak termuat
                </span>
                <span className="text-[11px] text-slate-500">
                  Periksa koneksi internet atau gunakan QRIS cetak outlet.
                </span>
              </div>
            ) : (
              <img
                src={QRIS_PLACEHOLDER_URL}
                alt="Kode QRIS Pembayaran"
                onError={() => setQrisLoadError(true)}
                className="w-44 h-44 sm:w-52 sm:h-52 lg:w-56 lg:h-56 object-contain"
              />
            )}
          </div>
          <p className="text-xs text-slate-600 leading-snug max-w-xs">
            Arahkan kamera pelanggan ke kode QR untuk bayar{" "}
            <strong className="text-slate-900 tabular-nums">
              {formatRupiah(totalBill)}
            </strong>
            .
          </p>
        </div>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={isSaveDisabled}
        className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold text-white bg-brand-primary hover:bg-brand-primary-hover transition shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isSubmitting ? "Menyimpan..." : "Simpan Transaksi"}
      </button>
    </div>
  );
}
