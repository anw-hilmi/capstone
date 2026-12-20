import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import {
  LuTriangleAlert,
  LuWallet,
  LuShoppingBag,
  LuPackage,
  LuBanknote,
  LuQrCode,
} from "react-icons/lu";

import HeaderHalaman from "../../components/HeaderHalaman";
import KartuStatistik, {
  GridKartuStatistik,
} from "../../components/KartuStatistik";
import Tabel, { Td } from "../../components/Tabel";
import FilterSearch from "../../components/FilterSearch";
import { inventoryApi, transactionApi } from "../../services/api";

const SHIFT_TRX_KEY = "capcinku.shift-transactions.v1";
const SHIFT_RECAP_KEY = "capcinku.shift-recap.v1";
const FORECAST_KEY = "capcinku.forecast.v1";
const STOK_CACHE_KEY = "capcinku.stok-inventory-cache.v1";
const RINGKASAN_CACHE_KEY = "capcinku.ringkasan-cache.v1";
const AUTO_REFRESH_INTERVAL_MS = 10_000;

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

const getUnitMultiplier = (unit) =>
  ["kg", "kilogram"].includes(
    String(unit || "")
      .trim()
      .toLowerCase(),
  )
    ? 1000
    : 1;

function summarizeTransactions(transactions, targetDateStr) {
  let cash = 0;
  let qris = 0;
  let cashCount = 0;
  let qrisCount = 0;

  for (const trx of transactions || []) {
    const trxDate = toLocalDateKey(
      trx.date ?? trx.transactionDate ?? trx.createdAt,
    );
    if (trxDate !== targetDateStr) continue;

    const total =
      Number(trx.totalPrice ?? trx.total ?? trx.totalAmount ?? trx.amount) || 0;
    const method = String(
      trx.paymentMethod ?? trx.method ?? "CASH",
    ).toUpperCase();

    if (method === "QRIS" || method === "CASHLESS") {
      qris += total;
      qrisCount += 1;
    } else {
      cash += total;
      cashCount += 1;
    }
  }

  return {
    cash,
    qris,
    cashCount,
    qrisCount,
    transactionCount: cashCount + qrisCount,
  };
}

function readLocalTransactions() {
  try {
    const raw = localStorage.getItem(SHIFT_TRX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readPaymentSummary() {
  return summarizeTransactions(readLocalTransactions(), getLocalDateStr());
}

function readTargetSoldGram() {
  try {
    const raw = localStorage.getItem(FORECAST_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return (
      Number(
        parsed?.result?.forecast?.predicted_cincau_grams_rounded ??
          parsed?.prediction?.demandGram ??
          parsed?.demandGram ??
          parsed?.predictedDemandGram,
      ) || 0
    );
  } catch {
    return 0;
  }
}

function readLocalRekapItems() {
  try {
    const raw = localStorage.getItem(SHIFT_RECAP_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed) return [];
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
}

function readRingkasanCache() {
  try {
    const raw = localStorage.getItem(RINGKASAN_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.date !== getLocalDateStr()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function formatTanggalRekap(rawDate) {
  const dateKey = toLocalDateKey(rawDate);
  if (!dateKey) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${dateKey}T00:00:00`));
}

function normalizeRekapItems(items, fallbackSummary) {
  return (items || []).map((recap, idx) => ({
    id: recap.id || recap.transactionId || idx + 1,
    tanggal: formatTanggalRekap(
      recap.date ?? recap.recapDate ?? recap.createdAt,
    ),
    kasSistem: Number(recap.recordedCashPayment ?? fallbackSummary?.cash) || 0,
    kasFisik: Number(recap.actualMoneyInCash ?? recap.actualCash) || 0,
    qris: Number(recap.recordedCashlessPayment ?? fallbackSummary?.qris) || 0,
    catatan: recap.note ?? recap.notes ?? "",
  }));
}

const formatRupiah = (amount) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(Number(amount) || 0);

const formatGram = (amount) =>
  `${new Intl.NumberFormat("id-ID").format(Number(amount) || 0)} gr`;

const REKAP_UANG_HEADERS = [
  "Tanggal",
  "Kas Sistem",
  "Kas Fisik Laci",
  "Selisih",
  "QRIS",
  "Total Omzet",
  "Catatan Shift",
];

function KartuPembayaran({
  title,
  amount,
  count,
  percentage = 0,
  description,
  icon,
  amountColor = "text-slate-900",
  badgeClass = "bg-badge-tunai-bg text-badge-tunai-text",
  barColor = "bg-brand-primary",
}) {
  return (
    <div className="p-4 sm:p-5 rounded-xl border border-border-main bg-surface-card flex flex-col justify-between gap-3 min-w-0 h-full">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {icon && (
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${badgeClass}`}
              >
                {icon}
              </span>
            )}
            <span className="text-xs font-bold text-slate-700 truncate">
              {title}
            </span>
          </div>

          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold shrink-0 ${badgeClass}`}
          >
            {percentage}%
          </span>
        </div>

        <strong
          className={`text-lg sm:text-xl font-extrabold block tracking-tight tabular-nums wrap-break-word ${amountColor}`}
        >
          {amount}
        </strong>

        <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
          />
        </div>
      </div>

      <div className="pt-2 border-t border-border-main/60 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
        <span className="text-slate-500 leading-snug">{description}</span>
        {typeof count === "number" && (
          <span className="font-bold text-slate-700 shrink-0">{count} trk</span>
        )}
      </div>
    </div>
  );
}

export default function Ringkasan() {
  const initialCache = useMemo(() => readRingkasanCache(), []);

  const [totalActiveGram, setTotalActiveGram] = useState(
    () => initialCache?.totalActiveGram ?? 0,
  );
  const [yesterdayStockGram, setYesterdayStockGram] = useState(
    () => initialCache?.yesterdayStockGram ?? 0,
  );
  const [totalSoldGram, setTotalSoldGram] = useState(
    () => initialCache?.totalSoldGram ?? 0,
  );
  const [omzetGrowthPercent, setOmzetGrowthPercent] = useState(
    () => initialCache?.omzetGrowthPercent ?? null,
  );
  const [isLoading, setIsLoading] = useState(() => !initialCache);
  const [loadError, setLoadError] = useState("");

  const [paymentSummary, setPaymentSummary] = useState(
    () => initialCache?.paymentSummary ?? readPaymentSummary(),
  );
  const [rawRecaps, setRawRecaps] = useState(
    () => initialCache?.rawRecaps ?? readLocalRekapItems(),
  );
  const [targetSoldGram, setTargetSoldGram] = useState(
    () => initialCache?.targetSoldGram ?? readTargetSoldGram(),
  );
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");

  const lastSnapshotRef = useRef(
    initialCache ? JSON.stringify(initialCache) : "",
  );
  const isFetchingRef = useRef(false);

  const applySnapshot = useCallback((data) => {
    setTotalActiveGram(data.totalActiveGram ?? 0);
    setYesterdayStockGram(data.yesterdayStockGram ?? 0);
    setTotalSoldGram(data.totalSoldGram ?? 0);
    setOmzetGrowthPercent(data.omzetGrowthPercent ?? null);
    if (data.paymentSummary) setPaymentSummary(data.paymentSummary);
    if (Array.isArray(data.rawRecaps)) setRawRecaps(data.rawRecaps);
    if (typeof data.targetSoldGram === "number") {
      setTargetSoldGram(data.targetSoldGram);
    }
  }, []);

  const fetchAndSyncSummary = useCallback(
    async ({ silent = false } = {}) => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;

      if (!silent && !lastSnapshotRef.current) {
        setIsLoading(true);
      }

      try {
        const todayStr = getLocalDateStr();
        const yesterdayDate = new Date();
        yesterdayDate.setDate(yesterdayDate.getDate() - 1);
        const yesterdayStr = getLocalDateStr(yesterdayDate);

        const [itemRes, expiryRes, trxRes, recapRes] = await Promise.all([
          inventoryApi.getItems(),
          inventoryApi.getExpiryReport(),
          transactionApi.getTransactions().catch(() => null),
          transactionApi.getRecaps().catch(() => null),
        ]);

        const serverTransactions =
          trxRes?.transactions ??
          trxRes?.data ??
          (Array.isArray(trxRes) ? trxRes : null);
        const allTransactions = serverTransactions ?? readLocalTransactions();

        const todayPay = summarizeTransactions(allTransactions, todayStr);
        const yesterdayPay = summarizeTransactions(
          allTransactions,
          yesterdayStr,
        );
        const todayTotal = todayPay.cash + todayPay.qris;
        const yesterdayTotal = yesterdayPay.cash + yesterdayPay.qris;

        const omzetGrowth =
          yesterdayTotal > 0
            ? Math.round(((todayTotal - yesterdayTotal) / yesterdayTotal) * 100)
            : null;

        const serverRecaps =
          recapRes?.recaps ??
          recapRes?.data ??
          (Array.isArray(recapRes) ? recapRes : null);
        const nextRecaps = serverRecaps ?? readLocalRekapItems();
        const nextTarget = readTargetSoldGram();

        const cincau = (itemRes?.inventoryItems || []).find((item) =>
          item.name.toLowerCase().includes("cincau"),
        );

        if (!cincau) {
          setLoadError("Bahan inventaris Cincau belum tersedia di server.");
          return;
        }

        const multiplier = getUnitMultiplier(cincau.unit);
        const movementRes = await inventoryApi.getMovements({
          inventoryItemId: cincau.id,
          limit: 200,
        });

        const stockReport = (expiryRes?.items || []).find(
          (item) => item.inventoryItemId === cincau.id,
        );

        let activeGr = 0;
        let yesterdayGr = 0;
        for (const batch of stockReport?.batches || []) {
          const qty = Math.round(Number(batch.quantityRemaining) * multiplier);
          const entryDate = toLocalDateKey(batch.receivedAt);
          const expDate = batch.expiresAt ? batch.expiresAt.slice(0, 10) : "";
          const isValid =
            qty > 0 &&
            batch.status !== "EXPIRED" &&
            (!expDate || expDate >= todayStr);

          if (isValid) {
            activeGr += qty;
            if (entryDate && entryDate < todayStr) yesterdayGr += qty;
          }
        }

        let soldToday = 0;
        for (const mov of movementRes?.movements || []) {
          if (mov.type !== "SALE") continue;
          const movDate = toLocalDateKey(mov.createdAt);
          const qty = Math.round(Math.abs(Number(mov.quantity)) * multiplier);
          if (movDate === todayStr) soldToday += qty;
        }

        const nextPayload = {
          date: todayStr,
          totalActiveGram: activeGr,
          yesterdayStockGram: yesterdayGr,
          totalSoldGram: soldToday,
          omzetGrowthPercent: omzetGrowth,
          paymentSummary: todayPay,
          rawRecaps: nextRecaps,
          targetSoldGram: nextTarget,
        };
        const nextSnapshot = JSON.stringify(nextPayload);

        setLoadError("");
        if (nextSnapshot !== lastSnapshotRef.current) {
          lastSnapshotRef.current = nextSnapshot;
          localStorage.setItem(RINGKASAN_CACHE_KEY, nextSnapshot);
          applySnapshot(nextPayload);
        }
      } catch (error) {
        if (!lastSnapshotRef.current) {
          setLoadError(
            error?.message || "Gagal memuat ringkasan stok dari server.",
          );
        }
      } finally {
        isFetchingRef.current = false;
        setIsLoading(false);
      }
    },
    [applySnapshot],
  );

  useEffect(() => {
    fetchAndSyncSummary({ silent: Boolean(lastSnapshotRef.current) });
  }, [fetchAndSyncSummary]);

  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        fetchAndSyncSummary({ silent: true });
      }
    };

    const handleStorageSync = (e) => {
      if (e.key === RINGKASAN_CACHE_KEY && e.newValue) {
        const cached = readRingkasanCache();
        if (cached && e.newValue !== lastSnapshotRef.current) {
          lastSnapshotRef.current = e.newValue;
          applySnapshot(cached);
        }
        return;
      }

      if (e.key === SHIFT_TRX_KEY || e.key === null) {
        setPaymentSummary(readPaymentSummary());
      }
      if (e.key === SHIFT_RECAP_KEY || e.key === null) {
        setRawRecaps(readLocalRekapItems());
      }
      if (e.key === FORECAST_KEY || e.key === null) {
        setTargetSoldGram(readTargetSoldGram());
      }
      if (
        [SHIFT_TRX_KEY, SHIFT_RECAP_KEY, FORECAST_KEY, STOK_CACHE_KEY].includes(
          e.key,
        )
      ) {
        fetchAndSyncSummary({ silent: true });
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchAndSyncSummary({ silent: true });
      }
    }, AUTO_REFRESH_INTERVAL_MS);

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("storage", handleStorageSync);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("storage", handleStorageSync);
    };
  }, [fetchAndSyncSummary, applySnapshot]);

  const rekapUangList = useMemo(
    () => normalizeRekapItems(rawRecaps, paymentSummary),
    [rawRecaps, paymentSummary],
  );

  const totalOmzet = paymentSummary.cash + paymentSummary.qris;
  const cashPercent = totalOmzet
    ? Math.round((paymentSummary.cash / totalOmzet) * 100)
    : 0;
  const qrisPercent = totalOmzet ? 100 - cashPercent : 0;

  const isLowStock = totalActiveGram <= 5000;
  const isTargetReached = targetSoldGram > 0 && totalSoldGram >= targetSoldGram;

  const filteredRekap = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rekapUangList.filter((item) => {
      const diff = item.kasFisik - item.kasSistem;
      const matchStatus =
        filterStatus === "all" ||
        (filterStatus === "sesuai" && diff === 0) ||
        (filterStatus === "selisih" && diff !== 0);

      const matchSearch =
        !q ||
        item.tanggal.toLowerCase().includes(q) ||
        (item.catatan || "").toLowerCase().includes(q);

      return matchStatus && matchSearch;
    });
  }, [rekapUangList, search, filterStatus]);

  const renderSelisihBadge = (diff) => {
    if (diff === 0) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-badge-tunai-bg text-badge-tunai-text">
          Rp 0 (Sesuai)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-danger-primary/10 text-danger-primary">
        {diff > 0 ? `+${formatRupiah(diff)}` : formatRupiah(diff)}
      </span>
    );
  };

  return (
    <section className="space-y-6">
      <HeaderHalaman
        title="Ringkasan Keuangan & Stok Hari Ini"
        subtitle="Pantau performa omzet harian, realisasi pemakaian gram cincau, dan status kas laci"
      />

      {loadError && (
        <p
          role="alert"
          className="rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger-text"
        >
          {loadError}
        </p>
      )}

      {isLoading && (
        <p className="text-sm text-slate-500">
          Memuat ringkasan dari server...
        </p>
      )}

      <GridKartuStatistik cols={3}>
        <KartuStatistik
          title="Total Omzet"
          value={formatRupiah(totalOmzet)}
          valueColor="text-brand-primary"
          icon={<LuWallet className="w-4 h-4" />}
        >
          {omzetGrowthPercent !== null ? (
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                  omzetGrowthPercent >= 0
                    ? "bg-badge-tunai-bg text-badge-tunai-text"
                    : "bg-danger-primary/10 text-danger-primary"
                }`}
              >
                {omzetGrowthPercent >= 0
                  ? `+${omzetGrowthPercent}%`
                  : `${omzetGrowthPercent}%`}
              </span>
              <span className="text-xs text-slate-500">vs kemarin</span>
            </div>
          ) : (
            <span className="text-xs text-slate-500">
              {paymentSummary.transactionCount} transaksi hari ini
            </span>
          )}
        </KartuStatistik>

        <KartuStatistik
          title="Cincau Terjual"
          value={formatGram(totalSoldGram)}
          valueColor="text-brand-primary"
          icon={<LuShoppingBag className="w-4 h-4" />}
          subtitle={
            targetSoldGram <= 0
              ? "Tercatat dari mutasi penjualan server"
              : isTargetReached
                ? `Target ${formatGram(targetSoldGram)} tercapai`
                : `Target harian ${formatGram(targetSoldGram)}`
          }
          subColor="text-slate-500"
        />

        <KartuStatistik
          title="Sisa Stok Aktif"
          value={formatGram(totalActiveGram)}
          valueColor={
            isLowStock ? "text-badge-warning-text" : "text-brand-primary"
          }
          icon={<LuPackage className="w-4 h-4" />}
        >
          {yesterdayStockGram > 0 ? (
            <div className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold bg-badge-warning-bg text-badge-warning-text border border-badge-warning-border gap-1.5">
              <LuTriangleAlert className="w-3.5 h-3.5 shrink-0" />
              <span>{formatGram(yesterdayStockGram)} sisa kemarin</span>
            </div>
          ) : (
            <p className="text-xs text-slate-500 font-medium">
              Semua stok masuk hari ini
            </p>
          )}
        </KartuStatistik>
      </GridKartuStatistik>

      <div className="bg-white p-4 sm:p-6 rounded-2xl border border-border-main shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <div>
            <h4 className="font-bold text-slate-900 text-sm sm:text-base">
              Komposisi Pembayaran Hari Ini
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan uang fisik di laci kasir dan saldo masuk rekening
              QRIS
            </p>
          </div>
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-surface-card border border-border-main text-xs text-slate-700 font-bold w-fit">
            Total {paymentSummary.transactionCount} Transaksi
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
          <KartuPembayaran
            title="Pembayaran Tunai"
            amount={formatRupiah(paymentSummary.cash)}
            count={paymentSummary.cashCount}
            percentage={cashPercent}
            description="Tersimpan di laci kasir"
            icon={<LuBanknote className="w-4 h-4" />}
            badgeClass="bg-badge-tunai-bg text-badge-tunai-text"
            barColor="bg-brand-primary"
          />
          <KartuPembayaran
            title="Pembayaran QRIS"
            amount={formatRupiah(paymentSummary.qris)}
            count={paymentSummary.qrisCount}
            percentage={qrisPercent}
            amountColor="text-badge-qris-text"
            description="Masuk rekening usaha"
            icon={<LuQrCode className="w-4 h-4" />}
            badgeClass="bg-badge-qris-bg text-badge-qris-text"
            barColor="bg-badge-qris-text"
          />
        </div>
      </div>

      <div className="bg-white p-4 sm:p-6 rounded-2xl border border-border-main shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border-main">
          <div>
            <h4 className="font-bold text-slate-900 text-sm sm:text-base">
              Rekap Keuangan &amp; Tutup Kasir Harian
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Riwayat perbandingan kas tunai sistem, kas fisik laci, dan
              pemasukan QRIS
            </p>
          </div>

          <div className="w-full lg:w-auto">
            <FilterSearch
              search={search}
              onSearchChange={setSearch}
              searchPlaceholder="Cari tanggal atau catatan..."
              filters={[
                {
                  key: "status",
                  value: filterStatus,
                  onChange: setFilterStatus,
                  options: [
                    { value: "all", label: "Semua Status" },
                    { value: "sesuai", label: "Sesuai Sistem" },
                    { value: "selisih", label: "Ada Selisih" },
                  ],
                },
              ]}
            />
          </div>
        </div>

        <Tabel
          headers={REKAP_UANG_HEADERS}
          data={filteredRekap}
          emptyMessage="Belum ada data rekap tutup kasir."
          mobileCard={(item) => {
            const diff = item.kasFisik - item.kasSistem;
            const rowOmzet = item.kasSistem + item.qris;
            return {
              topLeft: {
                label: "Tanggal",
                value: item.tanggal,
              },
              topRight: {
                label: "Status Kas",
                value: renderSelisihBadge(diff),
              },
              bottomLeft: {
                label: "Total Omzet",
                value: formatRupiah(rowOmzet),
                valueClass: "text-brand-primary",
              },
              details: [
                {
                  label: "Kas Sistem / Fisik",
                  value: `${formatRupiah(item.kasSistem)} / ${formatRupiah(item.kasFisik)}`,
                },
                { label: "QRIS", value: formatRupiah(item.qris) },
                { label: "Catatan", value: item.catatan || "-" },
              ],
            };
          }}
          renderRow={(item) => {
            const diff = item.kasFisik - item.kasSistem;
            const rowOmzet = item.kasSistem + item.qris;
            return (
              <tr key={item.id}>
                <Td className="font-semibold text-slate-900 text-xs whitespace-nowrap">
                  {item.tanggal}
                </Td>
                <Td className="text-slate-700 text-xs whitespace-nowrap">
                  {formatRupiah(item.kasSistem)}
                </Td>
                <Td className="font-semibold text-slate-900 text-xs whitespace-nowrap">
                  {formatRupiah(item.kasFisik)}
                </Td>
                <Td className="whitespace-nowrap">
                  {renderSelisihBadge(diff)}
                </Td>
                <Td className="text-badge-qris-text font-semibold text-xs whitespace-nowrap">
                  {formatRupiah(item.qris)}
                </Td>
                <Td className="font-extrabold text-brand-primary text-xs whitespace-nowrap">
                  {formatRupiah(rowOmzet)}
                </Td>
                <Td className="text-slate-500 text-xs max-w-xs truncate">
                  {item.catatan || "-"}
                </Td>
              </tr>
            );
          }}
        />
      </div>
    </section>
  );
}
