import { useCallback, useEffect, useMemo, useState } from "react";
import { LuSend } from "react-icons/lu";
import HeaderHalaman from "../../components/HeaderHalaman";
import KartuStatistik, {
  GridKartuStatistik,
} from "../../components/KartuStatistik";
import { useToast } from "../../hooks/useToast";
import { forecastApi } from "../../services/forecastApi";

const SHIFT_TRX_KEY = "capcinku.shift-transactions.v1";
const FORECAST_KEY = "capcinku.forecast.v1";
const FEEDBACK_KEY = "capcinku.forecast-feedback.v1";

function getLocalTodayStr() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function readActualSoldGram() {
  try {
    const todayStr = getLocalTodayStr();
    const raw = localStorage.getItem(SHIFT_TRX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return 0;
    return parsed
      .filter((trx) => trx.date === todayStr)
      .reduce((sum, trx) => sum + (Number(trx.totalGram) || 0), 0);
  } catch {
    return 0;
  }
}

function readTargetAiGram() {
  try {
    const raw = localStorage.getItem(FORECAST_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return (
      Number(parsed?.result?.forecast?.predicted_cincau_grams_rounded) ||
      Number(parsed?.prediction?.demandGram) ||
      0
    );
  } catch {
    return 0;
  }
}

const formatGram = (amount) =>
  `${new Intl.NumberFormat("id-ID").format(Number(amount) || 0)} gr`;

export default function FeedbackRamalan({ currentUser }) {
  const { showToast } = useToast();
  const [targetAiGram, setTargetAiGram] = useState(readTargetAiGram);
  const [actualSoldGram, setActualSoldGram] = useState(readActualSoldGram);
  const [isLoadingTarget, setIsLoadingTarget] = useState(
    () => readTargetAiGram() === 0,
  );
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const todayStr = getLocalTodayStr();

  const loadTodayForecast = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setIsLoadingTarget(true);
      try {
        const res = await forecastApi.getRecaps();
        const recaps = Array.isArray(res?.data) ? res.data : [];
        const todayRecap = recaps.find(
          (item) => String(item.tanggal || "").slice(0, 10) === todayStr,
        );

        if (todayRecap?.predicted_grams_rounded != null) {
          setTargetAiGram(Number(todayRecap.predicted_grams_rounded) || 0);
        }
      } catch {
        // Biarkan fallback dari localStorage jika gagal
      } finally {
        if (!silent) setIsLoadingTarget(false);
      }
    },
    [todayStr],
  );

  useEffect(() => {
    loadTodayForecast({ silent: readTargetAiGram() > 0 });

    const handleStorage = (e) => {
      if (e.key === SHIFT_TRX_KEY || e.key === null) {
        setActualSoldGram(readActualSoldGram());
      }
      if (e.key === FORECAST_KEY || e.key === null) {
        setTargetAiGram(readTargetAiGram());
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [loadTodayForecast]);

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

    const formattedFeedback = `${note.trim()} — ${author}`;

    setIsSubmitting(true);
    try {
      await forecastApi.updateActual(todayStr, {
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
          date: todayStr,
          actualGrams: actualSoldGram,
          createdAt: new Date().toISOString(),
        };
        localStorage.setItem(FEEDBACK_KEY, JSON.stringify([...list, newEntry]));
      } catch {
        // Abaikan error quota storage
      }

      setNote("");
      showToast("Feedback & realisasi berhasil dikirim.");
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
          value={formatGram(actualSoldGram)}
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
