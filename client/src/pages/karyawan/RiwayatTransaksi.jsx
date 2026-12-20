import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import HeaderHalaman from "../../components/HeaderHalaman";
import FilterSearch from "../../components/FilterSearch";
import Tabel, { Td } from "../../components/Tabel";
import KartuStatistik, {
  GridKartuStatistik,
} from "../../components/KartuStatistik";
import { useToast } from "../../hooks/useToast";
import { inventoryApi, transactionApi } from "../../services/api";

const SHIFT_TRX_KEY = "capcinku.shift-transactions.v1";
const SHIFT_RECAP_KEY = "capcinku.shift-recap.v1";
const AUTO_REFRESH_INTERVAL_MS = 10_000;

const SIZE_LABELS = {
  SMALL: "Kecil",
  MEDIUM: "Sedang",
  LARGE: "Besar",
};

function formatSizeLabel(size) {
  if (!size || size === "-") return "";
  return SIZE_LABELS[String(size).trim().toUpperCase()] || size;
}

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

function formatLocalTime(rawDate) {
  if (!rawDate) return "-";
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return "-";
  return parsed.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function safeSetItem(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Abaikan error quota / pembatasan storage browser
  }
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

function readTodayTransactions() {
  const todayStr = getLocalDateStr();
  return readAllStoredTransactions().filter(
    (trx) => toLocalDateKey(trx.date ?? trx.createdAt) === todayStr,
  );
}

function readTodayRecap() {
  try {
    const todayStr = getLocalDateStr();
    const raw = localStorage.getItem(SHIFT_RECAP_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed) return null;
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const match = list.find(
      (item) => toLocalDateKey(item?.date ?? item?.createdAt) === todayStr,
    );
    if (!match) return null;
    return {
      date: todayStr,
      transactionId: match.transactionId ?? match.id ?? null,
      actualCash: String(match.actualCash ?? match.actualMoneyInCash ?? ""),
      note: match.note ?? match.notes ?? "",
    };
  } catch {
    return null;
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
    const gram = cincauRecipe
      ? Math.round((Number(cincauRecipe.quantity) || 0) * multiplier)
      : 0;
    productMap.set(String(product.id), {
      name: product.name,
      size: product.size,
      gram,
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

function normalizeServerTransaction(trx, localMap, catalog) {
  const localMatch = localMap.get(trx.id);
  const rawDate = trx.date ?? trx.transactionDate ?? trx.createdAt;
  const rawMethod = String(
    trx.paymentMethod ?? trx.method ?? localMatch?.method ?? "CASH",
  ).toUpperCase();
  const rawItems = trx.details ?? trx.items ?? trx.transactionItems ?? [];

  const builtSummary = Array.isArray(rawItems)
    ? rawItems
        .map((item) => {
          const qty = Number(item.quantity ?? item.qty) || 1;
          const productId = item.productId ?? item.product?.id;
          const mapped =
            productId !== undefined && productId !== null
              ? catalog.productMap.get(String(productId))
              : null;
          const name =
            item.productName ??
            item.product?.name ??
            mapped?.name ??
            item.name ??
            "Menu";
          const sizeText = formatSizeLabel(
            item.size ?? item.product?.size ?? mapped?.size,
          );
          return `${qty}x ${name}${sizeText ? ` (${sizeText})` : ""}`;
        })
        .join(", ")
    : "";

  const directRaw = trx.totalCincauUsed ?? trx.totalGram ?? trx.cincauGram;
  const directNum =
    directRaw !== undefined && directRaw !== null ? Number(directRaw) : NaN;
  const itemsGram = calculateItemsGram(rawItems, catalog);
  const hasCatalog = catalog.productMap.size > 0;

  const totalGram =
    Number.isFinite(directNum) && directNum > 0
      ? directNum
      : itemsGram !== null
        ? itemsGram
        : !hasCatalog && Number.isFinite(Number(localMatch?.totalGram))
          ? Number(localMatch.totalGram)
          : Number.isFinite(directNum)
            ? directNum
            : 0;

  return {
    id: trx.id,
    date: toLocalDateKey(rawDate) || getLocalDateStr(),
    time: trx.time ?? localMatch?.time ?? formatLocalTime(rawDate),
    itemsSummary:
      trx.itemsSummary || builtSummary || localMatch?.itemsSummary || "-",
    totalGram,
    method: rawMethod === "QRIS" || rawMethod === "CASHLESS" ? "QRIS" : "TUNAI",
    total:
      Number(trx.totalPrice ?? trx.total ?? trx.totalAmount ?? trx.amount) || 0,
    recapped:
      trx.recapped !== undefined
        ? Boolean(trx.recapped)
        : Boolean(trx.recap || localMatch?.recapped),
  };
}

const formatRupiah = (amount) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(Number(amount) || 0);

const formatGram = (amount) =>
  `${new Intl.NumberFormat("id-ID").format(Number(amount) || 0)} gr`;

const TRANSAKSI_HEADERS = [
  "Waktu",
  "Item Terjual",
  "Cincau Terpakai",
  "Metode",
  "Total",
];

export default function RiwayatTransaksi({ currentUser }) {
  const { showToast } = useToast();
  const [transactions, setTransactions] = useState(readTodayTransactions);
  const [savedRecap, setSavedRecap] = useState(readTodayRecap);
  const [subTab, setSubTab] = useState("list");
  const [search, setSearch] = useState("");
  const [filterMethod, setFilterMethod] = useState("all");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [actualCash, setActualCash] = useState(
    () => readTodayRecap()?.actualCash ?? "",
  );
  const [shiftNote, setShiftNote] = useState(
    () => readTodayRecap()?.note ?? "",
  );

  const submitLock = useRef(false);
  const isFetchingRef = useRef(false);
  const catalogRef = useRef({
    cincauId: undefined,
    multiplier: 1,
    productMap: new Map(),
  });
  const lastTrxSnapshotRef = useRef(JSON.stringify(readTodayTransactions()));
  const lastRecapSnapshotRef = useRef(JSON.stringify(readTodayRecap()));

  const syncFromServer = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    try {
      const todayStr = getLocalDateStr();
      const [trxRes, recapRes, itemRes, productRes] = await Promise.all([
        transactionApi.getTransactions().catch(() => null),
        transactionApi.getRecaps().catch(() => null),
        inventoryApi.getItems().catch(() => null),
        inventoryApi.getProducts().catch(() => null),
      ]);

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
        const storedAll = readAllStoredTransactions();
        const localMap = new Map(storedAll.map((item) => [item.id, item]));
        const normalizedToday = serverTransactions
          .map((trx) =>
            normalizeServerTransaction(trx, localMap, catalogRef.current),
          )
          .filter((trx) => trx.date === todayStr);

        const nextTrxSnapshot = JSON.stringify(normalizedToday);
        if (nextTrxSnapshot !== lastTrxSnapshotRef.current) {
          lastTrxSnapshotRef.current = nextTrxSnapshot;
          const otherDays = storedAll.filter(
            (trx) => toLocalDateKey(trx.date ?? trx.createdAt) !== todayStr,
          );
          safeSetItem(
            SHIFT_TRX_KEY,
            JSON.stringify([...normalizedToday, ...otherDays]),
          );
          setTransactions(normalizedToday);
        }
      }

      const serverRecaps =
        recapRes?.recaps ??
        recapRes?.data ??
        (Array.isArray(recapRes) ? recapRes : null);

      if (Array.isArray(serverRecaps)) {
        const todayServerRecap = serverRecaps.find(
          (item) =>
            toLocalDateKey(item?.date ?? item?.recapDate ?? item?.createdAt) ===
            todayStr,
        );

        if (todayServerRecap) {
          const normalizedRecap = {
            date: todayStr,
            transactionId:
              todayServerRecap.transactionId ?? todayServerRecap.id ?? null,
            actualCash: String(
              todayServerRecap.actualMoneyInCash ??
                todayServerRecap.actualCash ??
                "",
            ),
            note: todayServerRecap.note ?? todayServerRecap.notes ?? "",
          };
          const nextRecapSnapshot = JSON.stringify(normalizedRecap);
          if (nextRecapSnapshot !== lastRecapSnapshotRef.current) {
            lastRecapSnapshotRef.current = nextRecapSnapshot;
            safeSetItem(SHIFT_RECAP_KEY, JSON.stringify(normalizedRecap));
            setSavedRecap(normalizedRecap);
            setActualCash((prev) =>
              prev === "" ? normalizedRecap.actualCash : prev,
            );
            setShiftNote((prev) => (prev === "" ? normalizedRecap.note : prev));
          }
        }
      }
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    syncFromServer();
  }, [syncFromServer]);

  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        syncFromServer();
      }
    };

    const handleStorage = (e) => {
      if (e.key === SHIFT_TRX_KEY || e.key === null) {
        const nextTrx = readTodayTransactions();
        const nextSnap = JSON.stringify(nextTrx);
        if (nextSnap !== lastTrxSnapshotRef.current) {
          lastTrxSnapshotRef.current = nextSnap;
          setTransactions(nextTrx);
        }
        syncFromServer();
      }
      if (e.key === SHIFT_RECAP_KEY || e.key === null) {
        const nextRecap = readTodayRecap();
        const nextSnap = JSON.stringify(nextRecap);
        if (nextSnap !== lastRecapSnapshotRef.current) {
          lastRecapSnapshotRef.current = nextSnap;
          setSavedRecap(nextRecap);
          if (nextRecap) {
            setActualCash(nextRecap.actualCash);
            setShiftNote(nextRecap.note);
          }
        }
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        syncFromServer();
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
  }, [syncFromServer]);

  const summary = useMemo(() => {
    let omzet = 0;
    let tunai = 0;
    let qris = 0;
    let totalGram = 0;

    for (const trx of transactions) {
      const total = Number(trx.total) || 0;
      omzet += total;
      if (trx.method === "QRIS") qris += total;
      else tunai += total;
      totalGram += Number(trx.totalGram) || 0;
    }

    return {
      omzet,
      tunai,
      qris,
      totalGram,
      count: transactions.length,
    };
  }, [transactions]);

  const shiftInfo = useMemo(() => {
    const dateText = new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
    const cashier = currentUser?.userName || "Kasir";
    return `${dateText} • Shift Pegawai: ${cashier}`;
  }, [currentUser]);

  const keyword = search.trim().toLowerCase();

  const filteredTransactions = transactions.filter((trx) => {
    const matchMethod = filterMethod === "all" || trx.method === filterMethod;
    const matchSearch =
      !keyword ||
      [trx.itemsSummary, trx.method, trx.time].some((val) =>
        String(val).toLowerCase().includes(keyword),
      );
    return matchMethod && matchSearch;
  });

  const cashDiff = (Number(actualCash) || 0) - summary.tunai;
  const unrecappedTrx = transactions.find((trx) => !trx.recapped);

  const handleSaveRecap = async (e) => {
    e.preventDefault();
    if (submitLock.current || isSubmitting) return;

    if (!unrecappedTrx) {
      showToast(
        transactions.length === 0
          ? "Minimal harus ada 1 transaksi sebelum menyimpan rekap ke server."
          : "Transaksi terakhir sudah direkap ke server.",
        "error",
      );
      return;
    }

    const cashActualNum = Number(actualCash) || 0;
    const trimmedNote = shiftNote.trim();

    submitLock.current = true;
    setIsSubmitting(true);
    try {
      await transactionApi.createRecap(unrecappedTrx.id, {
        actualMoneyInCash: cashActualNum,
        actualMoneyInCashless: summary.qris,
        totalSales: summary.omzet,
        recordedCashPayment: summary.tunai,
        recordedCashlessPayment: summary.qris,
        totalCincauSold: summary.totalGram,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });

      const todayStr = getLocalDateStr();
      const updatedToday = transactions.map((trx) =>
        trx.id === unrecappedTrx.id ? { ...trx, recapped: true } : trx,
      );
      const otherDays = readAllStoredTransactions().filter(
        (trx) => toLocalDateKey(trx.date ?? trx.createdAt) !== todayStr,
      );
      safeSetItem(
        SHIFT_TRX_KEY,
        JSON.stringify([...updatedToday, ...otherDays]),
      );
      lastTrxSnapshotRef.current = JSON.stringify(updatedToday);
      setTransactions(updatedToday);

      const recapRecord = {
        date: todayStr,
        transactionId: unrecappedTrx.id,
        actualCash: String(cashActualNum),
        note: trimmedNote,
      };
      safeSetItem(SHIFT_RECAP_KEY, JSON.stringify(recapRecord));
      lastRecapSnapshotRef.current = JSON.stringify(recapRecord);
      setSavedRecap(recapRecord);

      showToast("Rekap tutup kasir berhasil dikirim ke server.");
      syncFromServer();
    } catch (error) {
      showToast(error?.message || "Gagal menyimpan rekap ke server.", "error");
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  const renderMethodBadge = (method) => (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
        method === "QRIS"
          ? "bg-badge-qris-bg text-badge-qris-text"
          : "bg-badge-tunai-bg text-badge-tunai-text"
      }`}
    >
      {method}
    </span>
  );

  return (
    <section className="space-y-6">
      <HeaderHalaman
        title="Riwayat Transaksi & Rekap Shift"
        subtitle={shiftInfo}
      >
        <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-xl bg-white border border-border-main shadow-2xs w-full sm:w-fit">
          <button
            type="button"
            onClick={() => setSubTab("list")}
            className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer text-center ${
              subTab === "list"
                ? "bg-brand-header text-slate-950 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Per Penjualan Masuk
          </button>

          <button
            type="button"
            onClick={() => setSubTab("rekap")}
            className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer text-center ${
              subTab === "rekap"
                ? "bg-brand-header text-slate-950 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Rekap 1 Hari Penuh
          </button>
        </div>
      </HeaderHalaman>

      {subTab === "list" && (
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-border-main shadow-2xs space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border-main">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Daftar Penjualan Masuk
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Menampilkan {filteredTransactions.length} transaksi masuk hari
                ini
              </p>
            </div>

            <div className="w-full lg:w-auto">
              <FilterSearch
                search={search}
                onSearchChange={setSearch}
                searchPlaceholder="Cari menu atau jam..."
                filters={[
                  {
                    key: "metode",
                    value: filterMethod,
                    onChange: setFilterMethod,
                    options: [
                      { value: "all", label: "Semua Metode" },
                      { value: "TUNAI", label: "Tunai" },
                      { value: "QRIS", label: "QRIS" },
                    ],
                  },
                ]}
              />
            </div>
          </div>

          <Tabel
            headers={TRANSAKSI_HEADERS}
            data={filteredTransactions}
            emptyMessage="Belum ada transaksi masuk hari ini."
            mobileCard={(item) => ({
              topLeft: {
                label: "Waktu Transaksi",
                value: `Pukul ${item.time}`,
              },
              topRight: {
                label: "Metode",
                value: renderMethodBadge(item.method),
              },
              bottomLeft: {
                label: "Total & Cincau Terpakai",
                value: `${formatRupiah(item.total)} • ${formatGram(item.totalGram)}`,
                valueClass: "text-brand-primary",
              },
              details: [{ label: "Item Terjual", value: item.itemsSummary }],
            })}
            renderRow={(item) => (
              <tr key={item.id}>
                <Td className="text-slate-500 text-xs font-medium whitespace-nowrap">
                  {item.time}
                </Td>
                <Td className="font-semibold text-slate-900 text-xs">
                  {item.itemsSummary}
                </Td>
                <Td className="text-slate-600 text-xs font-semibold whitespace-nowrap">
                  {formatGram(item.totalGram)}
                </Td>
                <Td className="text-center whitespace-nowrap">
                  {renderMethodBadge(item.method)}
                </Td>
                <Td className="font-extrabold text-brand-primary text-xs whitespace-nowrap">
                  {formatRupiah(item.total)}
                </Td>
              </tr>
            )}
          />

          <div className="p-4 rounded-xl bg-surface-card border border-border-main space-y-3">
            <span className="text-xs font-bold text-slate-800 block">
              Rekap 1 Hari Penuh
            </span>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-2.5 sm:p-3 rounded-lg bg-white border border-border-main/70 min-w-0">
                <span className="text-[11px] text-slate-500 block truncate">
                  Total Omzet
                </span>
                <strong className="text-sm font-extrabold text-brand-primary block mt-0.5 wrap-break-word">
                  {formatRupiah(summary.omzet)}
                </strong>
              </div>

              <div className="p-2.5 sm:p-3 rounded-lg bg-white border border-border-main/70 min-w-0">
                <span className="text-[11px] text-slate-500 block truncate">
                  Total Tunai
                </span>
                <strong className="text-sm font-bold text-slate-900 block mt-0.5 wrap-break-word">
                  {formatRupiah(summary.tunai)}
                </strong>
              </div>

              <div className="p-2.5 sm:p-3 rounded-lg bg-white border border-border-main/70 min-w-0">
                <span className="text-[11px] text-slate-500 block truncate">
                  Total QRIS
                </span>
                <strong className="text-sm font-bold text-slate-900 block mt-0.5 wrap-break-word">
                  {formatRupiah(summary.qris)}
                </strong>
              </div>

              <div className="p-2.5 sm:p-3 rounded-lg bg-white border border-border-main/70 min-w-0">
                <span className="text-[11px] text-slate-500 block truncate">
                  Cincau Terjual
                </span>
                <strong className="text-sm font-bold text-slate-900 block mt-0.5 wrap-break-word">
                  {formatGram(summary.totalGram)}
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === "rekap" && (
        <div className="space-y-6">
          <GridKartuStatistik cols={4}>
            <KartuStatistik
              title="Total Omzet Hari Ini"
              value={formatRupiah(summary.omzet)}
              subtitle={`Dari ${summary.count} transaksi berhasil`}
            />
            <KartuStatistik
              title="Total Pembayaran Tunai"
              value={formatRupiah(summary.tunai)}
              subtitle="Wajib sesuai dengan kas laci"
            />
            <KartuStatistik
              title="Total Pembayaran QRIS"
              value={formatRupiah(summary.qris)}
              subtitle="Terkonfirmasi otomatis"
              subColor="text-badge-tunai-text"
            />
            <KartuStatistik
              title="Total Cincau Terjual"
              value={formatGram(summary.totalGram)}
              subtitle={
                savedRecap
                  ? "Rekap hari ini sudah tersimpan"
                  : "Terhitung otomatis dari transaksi"
              }
              subColor="text-badge-tunai-text"
            />
          </GridKartuStatistik>

          <form
            onSubmit={handleSaveRecap}
            className="bg-white rounded-2xl p-4 sm:p-6 border border-border-main shadow-2xs space-y-5 sm:space-y-6"
          >
            <div className="pb-4 border-b border-border-main">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Laporan Tutup Kasir (Setor Kas Fisik Aktual)
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Hitung uang tunai fisik di laci kasir saat pergantian/tutup
                shift lalu simpan ke server.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-surface-card border border-border-main flex flex-col justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Kas Tunai Tercatat Sistem
                </span>
                <strong className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1.5">
                  {formatRupiah(summary.tunai)}
                </strong>
                <span className="text-[11px] text-slate-400 mt-1">
                  Otomatis dari transaksi tunai hari ini
                </span>
              </div>

              <div className="p-4 rounded-xl bg-surface-card border border-border-main space-y-2">
                <label
                  htmlFor="kas-aktual-input"
                  className="block text-xs font-bold text-slate-700"
                >
                  Kas Fisik Aktual di Laci
                </label>

                <div className="flex items-stretch gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      Rp
                    </span>
                    <input
                      id="kas-aktual-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      required
                      disabled={isSubmitting}
                      placeholder="0"
                      value={
                        actualCash !== ""
                          ? new Intl.NumberFormat("id-ID").format(
                              Number(actualCash),
                            )
                          : ""
                      }
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "");
                        setActualCash(digits);
                      }}
                      className="w-full pl-9 pr-3.5 py-2.5 text-right text-sm font-extrabold text-slate-900 bg-white border border-border-main rounded-xl focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setActualCash(String(summary.tunai))}
                    className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-brand-mint hover:bg-brand-mint-hover text-brand-primary transition shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    Sesuai Sistem
                  </button>
                </div>

                <span className="text-[11px] text-slate-400 block">
                  Ketik jumlah uang fisik atau klik &ldquo;Sesuai Sistem&rdquo;
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="catatan-shift-input"
                className="block text-xs font-bold text-slate-700"
              >
                Catatan Shift{" "}
                <span className="text-slate-400 font-normal">(Opsional)</span>
              </label>
              <input
                id="catatan-shift-input"
                type="text"
                autoComplete="off"
                disabled={isSubmitting}
                value={shiftNote}
                onChange={(e) => setShiftNote(e.target.value)}
                placeholder="Contoh: Uang receh kembalian aman, tidak ada selisih."
                className="w-full py-2.5 px-3.5 text-xs sm:text-sm text-slate-800 placeholder-slate-400 bg-white border border-border-main rounded-xl focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary disabled:bg-surface-muted"
              />
            </div>

            <div className="pt-4 border-t border-border-main flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between sm:justify-start gap-2 ${
                  cashDiff === 0
                    ? "bg-badge-tunai-bg/50 border-brand-primary/20 text-badge-tunai-text"
                    : "bg-danger-primary/5 border-danger-primary/20 text-danger-primary"
                }`}
              >
                <span className="text-slate-600 font-medium">
                  Status Selisih:
                </span>
                <strong className="font-extrabold">
                  {cashDiff === 0
                    ? "Rp 0 (Sesuai)"
                    : `${cashDiff > 0 ? "+" : ""}${formatRupiah(cashDiff)} (${
                        cashDiff > 0 ? "Lebih" : "Kurang"
                      })`}
                </strong>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !unrecappedTrx}
                className="w-full sm:w-auto sm:min-w-48 py-3 px-6 rounded-xl text-xs sm:text-sm font-bold text-white bg-brand-primary hover:bg-brand-primary-hover transition shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? "Menyimpan..." : "Simpan Rekap Harian"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
