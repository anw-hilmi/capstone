import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LuSend } from "react-icons/lu";
import HeaderHalaman from "../../components/HeaderHalaman";
import KartuStatistik, {
  GridKartuStatistik,
} from "../../components/KartuStatistik";
import { useToast } from "../../hooks/useToast";
import { forecastApi } from "../../services/forecastApi";
import { inventoryApi, transactionApi } from "../../services/api";

const SHIFT_TRX_KEY = "capcinku.shift-transactions.v1";
const FORECAST_KEY = "capcinku.forecast.v1";
const FEEDBACK_KEY = "capcinku.forecast-feedback.v1";
const AUTO_REFRESH_INTERVAL_MS = 10_000;

function getUnitMultiplier(unit) {
  return ["kg", "kilogram"].includes(
    String(unit || "")
      .trim()
      .toLowerCase(),
  )
    ? 1000
    : 1;
}

function getLocalDateStr(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function toLocalDateKey(rawDate) {
  if (!rawDate) return "";
  if (typeof rawDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return rawDate;
  }
  const parsed = new Date(rawDate);
  return Number.isNaN(parsed.getTime()) ? "" : getLocalDateStr(parsed);
}

function readAllStoredTransactions() {
  try {
    const raw = localStorage.getItem(SHIFT_TRX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readActualSoldGram() {
  const todayStr = getLocalDateStr();
  return readAllStoredTransactions()
    .filter((trx) => toLocalDateKey(trx.date ?? trx.createdAt) === todayStr)
    .reduce((sum, trx) => sum + (Number(trx.totalGram) || 0), 0);
}

function readTargetAiGram(todayStr = getLocalDateStr()) {
  try {
    const raw = localStorage.getItem(FORECAST_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed) return 0;
    const cachedDate = String(
      parsed?.date ??
        parsed?.tanggal ??
        parsed?.result?.tanggal ??
        parsed?.result?.forecast?.date ??
        parsed?.input?.tanggal ??
        "",
    ).slice(0, 10);
    if (cachedDate && cachedDate !== todayStr) return 0;

    return (
      Number(parsed?.result?.forecast?.predicted_cincau_grams_rounded) ||
      Number(parsed?.prediction?.demandGram) ||
      0
    );
  } catch {
    return 0;
  }
}

function buildProductCatalog(itemRes, productRes) {
  const cincau = (itemRes?.inventoryItems || []).find((item) =>
    String(item?.name || "")
      .toLowerCase()
      .includes("cincau"),
  );
  const multiplier = getUnitMultiplier(cincau?.unit);
  const productMap = new Map();

  for (const product of productRes?.products || []) {
    if (product?.id === undefined || product?.id === null) continue;
    const cincauRecipe = cincau
      ? (product.recipes || []).find(
          (recipe) => String(recipe.inventoryItemId) === String(cincau.id),
        )
      : null;
    productMap.set(String(product.id), {
      gram: cincauRecipe
        ? Math.round((Number(cincauRecipe.quantity) || 0) * multiplier)
        : 0,
    });
  }

  return {
    cincauId: cincau?.id,
    multiplier,
    productMap,
  };
}

function calculateItemsGram(rawItems, catalog) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return null;
  let total = 0;
  let hasResolved = false;

  for (const item of rawItems) {
    const qty = Number(item.quantity ?? item.qty) || 0;
    const directItemGram = Number(item.totalGram ?? item.cincauGram);
    if (item.totalGram !== undefined || item.cincauGram !== undefined) {
      if (Number.isFinite(directItemGram)) {
        total += directItemGram;
        hasResolved = true;
        continue;
      }
    }

    const productId = item.productId ?? item.product?.id;
    const mapped =
      productId !== undefined && productId !== null
        ? catalog.productMap.get(String(productId))
        : null;
    if (mapped) {
      total += mapped.gram * qty;
      hasResolved = true;
      continue;
    }

    const inlineRecipes = item.product?.recipes ?? item.recipes;
    if (Array.isArray(inlineRecipes) && catalog.cincauId !== undefined) {
      const cincauRecipe = inlineRecipes.find(
        (recipe) => String(recipe.inventoryItemId) === String(catalog.cincauId),
      );
      if (cincauRecipe) {
        total +=
          Math.round(
            (Number(cincauRecipe.quantity) || 0) * catalog.multiplier,
          ) * qty;
        hasResolved = true;
      }
    }
  }

  return hasResolved ? Math.round(total) : null;
}

function resolveTransactionGram(trx, localMap, catalog) {
  const localMatch = localMap.get(trx.id);
  const rawItems = trx.details ?? trx.items ?? trx.transactionItems ?? [];
  const directRaw = trx.totalCincauUsed ?? trx.totalGram ?? trx.cincauGram;
  const directNum =
    directRaw !== undefined && directRaw !== null ? Number(directRaw) : NaN;
  const itemsGram = calculateItemsGram(rawItems, catalog);
  const hasCatalog = catalog.productMap.size > 0;

  if (Number.isFinite(directNum) && directNum > 0) return directNum;
  if (itemsGram !== null) return itemsGram;
  if (!hasCatalog && Number.isFinite(Number(localMatch?.totalGram))) {
    return Number(localMatch.totalGram);
  }
  return Number.isFinite(directNum) ? directNum : 0;
}

const formatGram = (amount) =>
  `${new Intl.NumberFormat("id-ID").format(Number(amount) || 0)} gr`;

export default function FeedbackRamalan({ currentUser }) {
  const { showToast } = useToast();
  const [targetAiGram, setTargetAiGram] = useState(() => readTargetAiGram());
  const [actualSoldGram, setActualSoldGram] = useState(readActualSoldGram);
  const [isLoadingTarget, setIsLoadingTarget] = useState(
    () => readTargetAiGram() === 0,
  );
  const [isLoadingActual, setIsLoadingActual] = useState(
    () => readActualSoldGram() === 0,
  );
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isFetchingRef = useRef(false);
  const catalogRef = useRef({
    cincauId: undefined,
    multiplier: 1,
    productMap: new Map(),
  });

  const todayStr = getLocalDateStr();

  const loadTodayData = useCallback(async ({ silent = false } = {}) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    const currentDate = getLocalDateStr();
    if (!silent) {
      if (readTargetAiGram(currentDate) === 0) setIsLoadingTarget(true);
      if (readActualSoldGram() === 0) setIsLoadingActual(true);
    }

    try {
      const [recapRes, trxRes, itemRes, productRes] = await Promise.all([
        forecastApi.getRecaps().catch(() => null),
        transactionApi.getTransactions().catch(() => null),
        inventoryApi.getItems().catch(() => null),
        inventoryApi.getProducts().catch(() => null),
      ]);

      if (recapRes) {
        const recaps = Array.isArray(recapRes?.data) ? recapRes.data : [];
        const todayRecap = recaps.find(
          (item) => String(item.tanggal || "").slice(0, 10) === currentDate,
        );
        if (todayRecap?.predicted_grams_rounded != null) {
          setTargetAiGram(Number(todayRecap.predicted_grams_rounded) || 0);
        }
      }

      if (
        Array.isArray(itemRes?.inventoryItems) &&
        Array.isArray(productRes?.products)
      ) {
        catalogRef.current = buildProductCatalog(itemRes, productRes);
      }

      const serverTransactions =
        trxRes?.transactions ??
        trxRes?.data ??
        (Array.isArray(trxRes) ? trxRes : null);

      if (Array.isArray(serverTransactions)) {
        const localMap = new Map(
          readAllStoredTransactions().map((item) => [item.id, item]),
        );
        const totalTodayGram = serverTransactions
          .filter(
            (trx) =>
              toLocalDateKey(
                trx.date ?? trx.transactionDate ?? trx.createdAt,
              ) === currentDate,
          )
          .reduce(
            (sum, trx) =>
              sum + resolveTransactionGram(trx, localMap, catalogRef.current),
            0,
          );
        setActualSoldGram(Math.round(totalTodayGram));
      }
    } finally {
      isFetchingRef.current = false;
      setIsLoadingTarget(false);
      setIsLoadingActual(false);
    }
  }, []);

  useEffect(() => {
    loadTodayData({ silent: false });

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        loadTodayData({ silent: true });
      }
    };

    const handleStorage = (e) => {
      if (e.key === SHIFT_TRX_KEY || e.key === null) {
        setActualSoldGram(readActualSoldGram());
        loadTodayData({ silent: true });
      }
      if (e.key === FORECAST_KEY || e.key === null) {
        setTargetAiGram(readTargetAiGram());
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadTodayData({ silent: true });
      }
    }, AUTO_REFRESH_INTERVAL_MS);

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("storage", handleStorage);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("storage", handleStorage);
    };
  }, [loadTodayData]);

  const hasForecast = targetAiGram > 0;
  const diffGram = useMemo(
    () => actualSoldGram - targetAiGram,
    [actualSoldGram, targetAiGram],
  );
  const isNoteValid = note.trim().length > 0;
  const author = currentUser?.userName || "Karyawan";

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!hasForecast || !isNoteValid || isSubmitting) return;

    const currentDate = getLocalDateStr();
    const formattedFeedback = `${note.trim()} — ${author}`;

    setIsSubmitting(true);
    try {
      await forecastApi.updateActual(currentDate, {
        actual_grams: actualSoldGram,
        feedback: formattedFeedback,
      });

      try {
        const raw = localStorage.getItem(FEEDBACK_KEY);
        const existing = raw ? JSON.parse(raw) : [];
        const list = Array.isArray(existing) ? existing : [];
        const newEntry = {
          note: note.trim(),
          author,
          date: currentDate,
          actualGrams: actualSoldGram,
          createdAt: new Date().toISOString(),
        };
        localStorage.setItem(FEEDBACK_KEY, JSON.stringify([...list, newEntry]));
      } catch {
        // Abaikan error quota storage
      }

      setNote("");
      showToast("Feedback & realisasi berhasil dikirim.");
      loadTodayData({ silent: true });
    } catch (error) {
      showToast(
        error?.message || "Gagal mengirim feedback ke server.",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="space-y-5 sm:space-y-6">
      <HeaderHalaman
        title="Feedback Ramalan Penjualan"
        subtitle="Bantu evaluasi kesesuaian prediksi stok dengan kondisi lapangan hari ini."
      />

      {/* Perbandingan Target AI vs Realisasi Gram */}
      <GridKartuStatistik cols={2}>
        <KartuStatistik
          title="Target Prediksi AI"
          value={
            isLoadingTarget
              ? "Memuat..."
              : hasForecast
                ? formatGram(targetAiGram)
                : "Belum diatur"
          }
          subtitle="Bahan Baku Utama: Cincau"
        />
        <KartuStatistik
          title="Realisasi Terjual Hari Ini"
          value={isLoadingActual ? "Memuat..." : formatGram(actualSoldGram)}
          valueColor="text-brand-primary"
          subtitle={
            !hasForecast
              ? "Tercatat otomatis dari transaksi kasir"
              : diffGram >= 0
                ? `+${formatGram(diffGram)} di atas target`
                : `${formatGram(Math.abs(diffGram))} di bawah target`
          }
          subColor={
            !hasForecast
              ? "text-slate-500"
              : diffGram >= 0
                ? "text-badge-tunai-text"
                : "text-badge-warning-text"
          }
        />
      </GridKartuStatistik>

      {/* Card Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl p-4 sm:p-6 border border-border-main shadow-2xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Evaluasi &amp; Catatan Lapangan
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {hasForecast
                ? "Tulis kondisi cuaca, keramaian, atau kendala stok hari ini."
                : "Prediksi hari ini belum dijalankan oleh Admin."}
            </p>
          </div>
          <span className="self-start sm:self-auto px-3 py-1 rounded-full bg-surface-card border border-border-main text-[11px] font-medium text-slate-600">
            {todayStr}
          </span>
        </div>

        {/* Textarea */}
        <div className="space-y-2">
          {hasForecast && note.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setNote("")}
                className="text-[11px] font-semibold text-slate-400 hover:text-danger-primary transition cursor-pointer"
              >
                Bersihkan
              </button>
            </div>
          )}

          <textarea
            id="feedback-note-input"
            rows={5}
            required
            disabled={!hasForecast || isSubmitting}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              hasForecast
                ? "Contoh: Cuaca panas sejak siang, pembeli ramai saat jam pulang kuliah..."
                : "Menunggu Admin menjalankan prediksi AI hari ini..."
            }
            className="w-full p-3.5 sm:p-4 text-xs sm:text-sm text-slate-800 placeholder-slate-400 bg-surface-card/40 border border-border-main rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary leading-relaxed transition resize-y disabled:opacity-60 disabled:cursor-not-allowed"
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-border-main">
          <span className="text-[11px] text-slate-500 text-center sm:text-left">
            Pengirim: <strong className="text-slate-700">{author}</strong>
          </span>

          <button
            type="submit"
            disabled={!hasForecast || !isNoteValid || isSubmitting}
            className="w-full sm:w-auto sm:min-w-48 py-3 px-6 rounded-xl text-xs sm:text-sm font-bold text-white bg-brand-primary hover:bg-brand-primary-hover active:scale-[0.99] transition shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
          >
            <LuSend className="w-3.5 h-3.5" />
            {isSubmitting ? "Mengirim..." : "Kirim Feedback"}
          </button>
        </div>
      </form>
    </section>
  );
}
