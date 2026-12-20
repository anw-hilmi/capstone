import { useCallback, useEffect, useState } from "react";
import {
  LuSparkles,
  LuRefreshCw,
  LuLayoutDashboard,
  LuExternalLink,
} from "react-icons/lu";
import HeaderHalaman from "../../components/HeaderHalaman";
import Tabel, { Td } from "../../components/Tabel";
import DashboardStreamlitModal from "../../components/Admin/DashboardStreamlitModal";
import { useToast } from "../../hooks/useToast";
import { inventoryApi } from "../../services/api";
import { forecastApi } from "../../services/forecastApi";

const FORECAST_KEY = "capcinku.forecast.v1";
const FEEDBACK_KEY = "capcinku.forecast-feedback.v1";
const RECAPS_KEY = "capcinku.forecast-recaps.v1";
const AUTO_REFRESH_MS = 10_000;
const STREAMLIT_DASHBOARD_URL =
  "https://capcin-asweger-dashboard-model.streamlit.app/";

function getLocalTodayStr() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function getLocalTomorrowStr() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, "0"),
    String(tomorrow.getDate()).padStart(2, "0"),
  ].join("-");
}

const getUnitMultiplier = (unit) =>
  ["kg", "kilogram"].includes(
    String(unit || "")
      .trim()
      .toLowerCase(),
  )
    ? 1000
    : 1;

const DEFAULT_FORECAST = {
  tanggal: getLocalTomorrowStr(),
  isAcademicHoliday: 0,
  result: null,
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Abaikan error quota storage
  }
}

function readSavedForecast() {
  const tomorrowStr = getLocalTomorrowStr();
  const parsed = readJson(FORECAST_KEY, null);
  if (!parsed || typeof parsed !== "object") return DEFAULT_FORECAST;
  return {
    ...DEFAULT_FORECAST,
    ...parsed,
    tanggal:
      parsed.tanggal && parsed.tanggal >= tomorrowStr
        ? parsed.tanggal
        : tomorrowStr,
  };
}

function readSavedRecaps() {
  const parsed = readJson(RECAPS_KEY, []);
  return Array.isArray(parsed) ? parsed : [];
}

function readLatestFeedback() {
  const parsed = readJson(FEEDBACK_KEY, []);
  return Array.isArray(parsed) && parsed.length > 0 ? parsed.at(-1) : null;
}

const formatGram = (amount) =>
  `${new Intl.NumberFormat("id-ID").format(Number(amount) || 0)} gram cincau`;

const formatDateShort = (dateStr) =>
  dateStr ? String(dateStr).slice(0, 10) : "-";

function parseInsight(raw) {
  let insight = raw ?? null;
  if (typeof insight === "string") {
    const trimmed = insight.trim();
    if (!trimmed) return null;
    try {
      insight = JSON.parse(trimmed);
    } catch {
      return { overall_summary: trimmed };
    }
  }
  if (!insight || typeof insight !== "object") return null;

  const hasContent =
    Boolean(insight.overall_summary) ||
    (Array.isArray(insight.daily_insights) &&
      insight.daily_insights.length > 0) ||
    Boolean(insight.horizon_interpretation) ||
    Boolean(insight.data_quality_note) ||
    Boolean(insight.owner_context);

  return hasContent ? insight : null;
}

function mapRecapToResult(recap) {
  if (!recap) return null;
  const insight = parseInsight(
    recap.insight_ai ?? recap.insightAi ?? recap.insight,
  );

  return {
    forecast: {
      tanggal: recap.tanggal ? String(recap.tanggal).slice(0, 10) : "",
      is_academic_holiday: recap.is_academic_holiday ? 1 : 0,
      cuaca_prediksi: recap.cuaca_prediksi || null,
      sumber_cuaca: recap.sumber_cuaca || "tersimpan",
      is_hujan: Boolean(recap.is_hujan),
      bmkg_tp_sum_mm: Number(recap.bmkg_tp_sum_mm) || 0,
      predicted_cincau_grams_raw: Number(
        recap.predicted_grams_raw ?? recap.predicted_grams_rounded ?? 0,
      ),
      predicted_cincau_grams_rounded: Number(
        recap.predicted_grams_rounded ?? 0,
      ),
    },
    insight,
  };
}

function Opsi({ label, value, onChange, options }) {
  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-slate-700">
        {label}
      </label>
      <div className="grid grid-cols-2 gap-3">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`py-2.5 px-3 text-xs rounded-xl transition cursor-pointer ${
              value === opt.value
                ? "font-bold text-slate-900 bg-badge-tunai-bg border-2 border-brand-cta"
                : "font-semibold text-slate-600 bg-white border border-border-main hover:bg-surface-card-hover"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Peramalan() {
  const { showToast } = useToast();
  const [forecastState, setForecastState] = useState(readSavedForecast);
  const [latestFeedback, setLatestFeedback] = useState(readLatestFeedback);
  const [totalActiveGram, setTotalActiveGram] = useState(0);
  const [isLoadingStock, setIsLoadingStock] = useState(true);
  const [stockError, setStockError] = useState("");
  const [isPredicting, setIsPredicting] = useState(false);
  const [predictError, setPredictError] = useState("");

  const [recaps, setRecaps] = useState(readSavedRecaps);
  const [isLoadingRecaps, setIsLoadingRecaps] = useState(
    () => readSavedRecaps().length === 0,
  );
  const [recapError, setRecapError] = useState("");
  const [isDashboardModalOpen, setIsDashboardModalOpen] = useState(false);

  const { tanggal, isAcademicHoliday, result } = forecastState;
  const forecast = result?.forecast || null;
  const insight = result?.insight || null;
  const tomorrowStr = getLocalTomorrowStr();

  const recentFeedbacks = recaps
    .filter((item) => item.feedback && String(item.feedback).trim() !== "")
    .slice(0, 3);

  const loadRecaps = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setIsLoadingRecaps(true);
    setRecapError("");
    try {
      const res = await forecastApi.getRecaps();
      const nextRecaps = Array.isArray(res?.data) ? res.data : [];
      setRecaps(nextRecaps);
      writeJson(RECAPS_KEY, nextRecaps);

      if (nextRecaps.length > 0) {
        setForecastState((prev) => {
          if (prev.result?.forecast && prev.result?.insight) return prev;
          const targetDate = prev.tanggal || getLocalTomorrowStr();
          const hasInsight = (r) =>
            Boolean(parseInsight(r?.insight_ai ?? r?.insightAi ?? r?.insight));
          const matched =
            nextRecaps.find(
              (r) => formatDateShort(r.tanggal) === targetDate && hasInsight(r),
            ) ||
            nextRecaps.find(hasInsight) ||
            nextRecaps.find((r) => formatDateShort(r.tanggal) === targetDate) ||
            nextRecaps[0];
          const mapped = mapRecapToResult(matched);
          if (!mapped) return prev;
          if (prev.result?.forecast && !mapped.insight) return prev;

          const next = {
            tanggal: mapped.forecast.tanggal || targetDate,
            isAcademicHoliday: mapped.forecast.is_academic_holiday,
            result: mapped,
          };
          writeJson(FORECAST_KEY, next);
          return next;
        });
      }
    } catch (error) {
      if (!silent) {
        setRecapError(error?.message || "Gagal memuat rekap prediksi.");
      }
    } finally {
      if (!silent) setIsLoadingRecaps(false);
    }
  }, []);

  // Load awal + auto-refresh berkala & saat tab kembali aktif
  useEffect(() => {
    loadRecaps({ silent: readSavedRecaps().length > 0 });

    const intervalId = setInterval(() => {
      if (!document.hidden) {
        loadRecaps({ silent: true });
      }
    }, AUTO_REFRESH_MS);

    const handleVisibility = () => {
      if (!document.hidden) {
        loadRecaps({ silent: true });
      }
    };

    const handleStorage = (e) => {
      if (e.key === FEEDBACK_KEY || e.key === null) {
        setLatestFeedback(readLatestFeedback());
      }
      if (e.key === FORECAST_KEY || e.key === null) {
        setForecastState(readSavedForecast());
      }
      if (e.key === RECAPS_KEY || e.key === null) {
        setRecaps(readSavedRecaps());
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("storage", handleStorage);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("storage", handleStorage);
    };
  }, [loadRecaps]);

  useEffect(() => {
    let active = true;

    async function loadActiveStock() {
      setIsLoadingStock(true);
      setStockError("");
      try {
        const [itemRes, expiryRes] = await Promise.all([
          inventoryApi.getItems(),
          inventoryApi.getExpiryReport(),
        ]);

        const cincau = itemRes.inventoryItems.find((item) =>
          item.name.toLowerCase().includes("cincau"),
        );

        if (!cincau) {
          if (active) {
            setTotalActiveGram(0);
            setStockError("Bahan inventaris Cincau belum tersedia di server.");
          }
          return;
        }

        const multiplier = getUnitMultiplier(cincau.unit);
        const todayStr = getLocalTodayStr();
        const stockReport = expiryRes.items.find(
          (item) => item.inventoryItemId === cincau.id,
        );

        const activeGr = (stockReport?.batches || []).reduce((sum, batch) => {
          const qty = Math.round(Number(batch.quantityRemaining) * multiplier);
          const expDate = batch.expiresAt ? batch.expiresAt.slice(0, 10) : "";
          const isValid =
            qty > 0 &&
            batch.status !== "EXPIRED" &&
            (!expDate || expDate >= todayStr);
          return isValid ? sum + qty : sum;
        }, 0);

        if (active) setTotalActiveGram(activeGr);
      } catch (error) {
        if (active) {
          setStockError(
            error?.message || "Gagal memuat sisa stok dari server.",
          );
        }
      } finally {
        if (active) setIsLoadingStock(false);
      }
    }

    loadActiveStock();
    return () => {
      active = false;
    };
  }, []);

  const handleRunPrediction = async () => {
    if (!tanggal) {
      setPredictError("Tanggal wajib dipilih.");
      return;
    }

    setIsPredicting(true);
    setPredictError("");
    try {
      const data = await forecastApi.getInsight({
        tanggal,
        is_academic_holiday: isAcademicHoliday,
      });

      const f = data?.forecast;
      if (f) {
        await forecastApi.saveRecap({
          tanggal: f.tanggal || tanggal,
          is_academic_holiday: Boolean(
            f.is_academic_holiday ?? isAcademicHoliday,
          ),
          cuaca_prediksi: f.cuaca_prediksi || null,
          is_hujan: Boolean(f.is_hujan),
          bmkg_tp_sum_mm: Number(f.bmkg_tp_sum_mm) || 0,
          predicted_grams_raw: Number(
            f.predicted_cincau_grams_raw ??
              f.predicted_cincau_grams_rounded ??
              0,
          ),
          predicted_grams_rounded: Math.round(
            Number(f.predicted_cincau_grams_rounded ?? 0),
          ),
          insight_ai: data?.insight || null,
          feedback: null,
        });
      }

      const nextState = { tanggal, isAcademicHoliday, result: data };
      setForecastState(nextState);
      writeJson(FORECAST_KEY, nextState);

      await loadRecaps({ silent: true });
      showToast("Prediksi berhasil diperbarui & disimpan.");
    } catch (error) {
      setPredictError(error?.message || "Gagal menjalankan prediksi.");
    } finally {
      setIsPredicting(false);
    }
  };

  return (
    <section className="space-y-6">
      <HeaderHalaman
        title="Peramalan Stok & Ringkasan AI"
        subtitle="Pilih tanggal dan status libur akademik lalu tekan Prediksi untuk melihat perkiraan kebutuhan cincau & ringkasan AI"
      />

      {(stockError || predictError || recapError) && (
        <p
          role="alert"
          className="rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger-text"
        >
          {predictError || stockError || recapError}
        </p>
      )}

      {/* Baris Utama: Form & Hasil Prediksi */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Form Parameter */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-5 sm:p-6 border border-border-main shadow-2xs flex flex-col justify-between space-y-5">
          <div className="space-y-5">
            <h3 className="text-base font-bold text-slate-900">
              Parameter Fitur Model
            </h3>

            <div className="space-y-2">
              <label
                htmlFor="forecast-date"
                className="block text-xs font-semibold text-slate-700"
              >
                Tanggal Prediksi (Hari Penjualan Besok)
              </label>
              <input
                id="forecast-date"
                type="date"
                value={tanggal || tomorrowStr}
                onChange={(e) =>
                  setForecastState((prev) => {
                    const next = { ...prev, tanggal: e.target.value };
                    writeJson(FORECAST_KEY, next);
                    return next;
                  })
                }
                className="w-full py-2.5 px-3 text-xs rounded-xl border border-border-main bg-white text-slate-800 focus:outline-none focus:border-brand-cta"
              />
              <p className="text-[11px] text-slate-400">
                Prakiraan cuaca diambil otomatis dari API BMKG (Kel. Mojo,
                Gubeng).
              </p>
            </div>

            <Opsi
              label="Libur Akademik"
              value={isAcademicHoliday}
              onChange={(value) =>
                setForecastState((prev) => {
                  const next = { ...prev, isAcademicHoliday: value };
                  writeJson(FORECAST_KEY, next);
                  return next;
                })
              }
              options={[
                { label: "Ya", value: 1 },
                { label: "Tidak", value: 0 },
              ]}
            />
          </div>

          <button
            type="button"
            disabled={isPredicting}
            onClick={handleRunPrediction}
            className="w-full py-3.5 px-4 bg-brand-cta hover:bg-brand-cta-hover disabled:opacity-60 active:scale-[0.99] text-white font-bold text-sm rounded-xl shadow-2xs transition cursor-pointer"
          >
            {isPredicting ? "Memproses Prediksi..." : "Prediksi"}
          </button>
        </div>

        {/* Output Prediksi */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-5 sm:p-6 border border-border-main shadow-2xs flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Perkiraan Kebutuhan Cincau (Model Random Forest)
            </h3>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {forecast
                ? formatGram(forecast.predicted_cincau_grams_rounded)
                : "Belum diprediksi"}
            </div>
            {forecast ? (
              <div className="flex flex-wrap gap-2 pt-1">
                <span className="px-3 py-1 rounded-full bg-surface-card border border-border-main text-xs font-medium text-slate-700">
                  Tanggal: {forecast.tanggal}
                </span>
                <span className="px-3 py-1 rounded-full bg-surface-card border border-border-main text-xs font-medium text-slate-700">
                  Cuaca: {forecast.cuaca_prediksi || "Tidak tersedia"} (
                  {forecast.sumber_cuaca})
                </span>
                <span className="px-3 py-1 rounded-full bg-surface-card border border-border-main text-xs font-medium text-slate-700">
                  Libur: {forecast.is_academic_holiday ? "Ya" : "Tidak"}
                </span>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Tekan tombol <strong>Prediksi</strong> untuk menampilkan hasil
                perhitungan model dan data cuaca otomatis.
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-border-main flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs">
            <span className="text-slate-500 font-medium">
              Sisa stok aktif saat ini
            </span>
            <span className="font-bold text-brand-primary tabular-nums">
              {isLoadingStock ? "Memuat..." : formatGram(totalActiveGram)}
            </span>
          </div>
        </div>
      </div>

      {/* Ringkasan AI Groq (Full Width) */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-border-main shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <LuSparkles className="w-4 h-4 text-badge-ai-text shrink-0" />
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            Ringkasan AI Groq
          </h3>
        </div>

        {insight ? (
          <div className="space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <p className="font-medium text-slate-900">
              {insight.overall_summary}
            </p>
            {insight.daily_insights?.length > 0 && (
              <div className="space-y-2 pt-1">
                {insight.daily_insights.map((item, idx) => (
                  <p key={item.date || idx}>
                    <span className="font-semibold text-slate-900">
                      {item.date}:
                    </span>{" "}
                    {item.insight}
                  </p>
                ))}
              </div>
            )}
            <div className="pt-3 border-t border-border-main text-[11px] sm:text-xs text-slate-500 space-y-1">
              <p>{insight.horizon_interpretation}</p>
              <p>{insight.data_quality_note}</p>
              <p>{insight.owner_context}</p>
            </div>
          </div>
        ) : (
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            Pilih tanggal dan status libur akademik lalu tekan Prediksi untuk
            melihat ringkasan AI.
          </p>
        )}
      </div>

      {/* Feedback Pegawai (3 Terbaru) */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-border-main shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            Feedback Pegawai (3 Terbaru)
          </h3>
          <span className="text-[11px] text-slate-400">
            Auto-sync setiap 30 detik
          </span>
        </div>

        {recentFeedbacks.length > 0 ? (
          <div className="space-y-3">
            {recentFeedbacks.map((item) => (
              <div
                key={item.tanggal}
                className="rounded-xl bg-surface-card border border-border-main p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-brand-primary">
                    {formatDateShort(item.tanggal)}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {item.actual_grams != null
                      ? `Asli: ${formatGram(item.actual_grams)}`
                      : "Belum ada aktual"}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed wrap-break-word whitespace-pre-line">
                  {item.feedback}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-1">
            <div className="sm:col-span-3 rounded-xl bg-surface-card border border-border-main p-3.5">
              <span className="text-[10px] text-slate-400 font-semibold block uppercase tracking-wide">
                Status
              </span>
              <span className="text-sm font-bold text-brand-primary mt-1 block">
                {latestFeedback?.status || "Belum ada"}
              </span>
            </div>
            <div className="sm:col-span-9 rounded-xl bg-surface-card border border-border-main p-3.5">
              <span className="text-[10px] text-slate-400 font-semibold block uppercase tracking-wide">
                Catatan
              </span>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed mt-1 wrap-break-word">
                {latestFeedback?.note || "Belum ada catatan feedback."}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Tombol Pop-up Dashboard Penjualan & Prediksi Stok */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsDashboardModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-cta px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-2xs transition hover:bg-brand-cta-hover active:scale-[0.99] cursor-pointer"
        >
          <LuLayoutDashboard className="h-4 w-4 shrink-0" />
          <span>Dashboard Penjualan &amp; Prediksi Stok</span>
          <LuExternalLink className="h-3.5 w-3.5 shrink-0" />
        </button>
      </div>

      {/* Tabel Rekap Prediksi */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            Rekap Hasil Prediksi
          </h3>
          <button
            type="button"
            disabled={isLoadingRecaps}
            onClick={() => loadRecaps()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border-main bg-white hover:bg-surface-card-hover disabled:opacity-60 text-xs font-semibold text-brand-primary shadow-2xs transition cursor-pointer"
          >
            <LuRefreshCw
              className={`w-3.5 h-3.5 ${isLoadingRecaps ? "animate-spin" : ""}`}
            />
            {isLoadingRecaps ? "Memuat..." : "Muat ulang"}
          </button>
        </div>
        <Tabel
          headers={["Tanggal", "Libur", "Hasil Prediksi", "Hasil Asli"]}
          data={recaps}
          align="center"
          getRowKey={(item, idx) => item.tanggal || idx}
          emptyMessage={
            isLoadingRecaps
              ? "Memuat data rekap..."
              : "Belum ada data rekap prediksi."
          }
          renderRow={(item) => (
            <tr key={item.tanggal}>
              <Td className="font-semibold text-slate-800">
                {formatDateShort(item.tanggal)}
              </Td>
              <Td className="text-slate-600">
                {item.is_academic_holiday ? "Ya" : "Tidak"}
              </Td>
              <Td className="font-semibold text-slate-900 tabular-nums">
                {item.predicted_grams_rounded != null
                  ? formatGram(item.predicted_grams_rounded)
                  : "-"}
              </Td>
              <Td className="font-semibold text-brand-primary tabular-nums">
                {item.actual_grams != null
                  ? formatGram(item.actual_grams)
                  : "-"}
              </Td>
            </tr>
          )}
          mobileCard={(item) => ({
            topLeft: {
              label: "Tanggal",
              value: formatDateShort(item.tanggal),
            },
            topRight: {
              label: "Libur",
              value: (
                <span className="text-xs font-bold text-slate-700">
                  {item.is_academic_holiday ? "Ya" : "Tidak"}
                </span>
              ),
            },
            bottomLeft: {
              label: "Hasil Prediksi",
              value:
                item.predicted_grams_rounded != null
                  ? formatGram(item.predicted_grams_rounded)
                  : "-",
            },
            details: [
              {
                label: "Hasil Asli",
                value:
                  item.actual_grams != null
                    ? formatGram(item.actual_grams)
                    : "-",
              },
            ],
          })}
        />
      </div>

      <DashboardStreamlitModal
        isOpen={isDashboardModalOpen}
        onClose={() => setIsDashboardModalOpen(false)}
        url={STREAMLIT_DASHBOARD_URL}
      />
    </section>
  );
}
