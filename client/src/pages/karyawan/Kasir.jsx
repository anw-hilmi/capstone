import { useEffect, useState, useMemo, useCallback } from "react";
import { LuPackage } from "react-icons/lu";
import HeaderHalaman from "../../components/HeaderHalaman";
import FilterSearch from "../../components/FilterSearch";
import MenuCard from "../../components/karyawan/MenuCard";
import PesananPembayaran from "../../components/karyawan/PesananPembayaran";
import { useToast } from "../../hooks/useToast";
import { inventoryApi, transactionApi } from "../../services/api";

const SYNCED_PRODUCTS_KEY = "capcinku.synced-products.v1";
const SHIFT_TRX_KEY = "capcinku.shift-transactions.v1";

const SIZE_LABELS = {
  SMALL: "Kecil",
  MEDIUM: "Sedang",
  LARGE: "Besar",
};

const SIZE_ALIASES = {
  SMALL: "SMALL",
  KECIL: "SMALL",
  MEDIUM: "MEDIUM",
  SEDANG: "MEDIUM",
  LARGE: "LARGE",
  BESAR: "LARGE",
};

const SIZE_SECTIONS = [
  { key: "SMALL", label: "Kecil" },
  { key: "MEDIUM", label: "Sedang" },
  { key: "LARGE", label: "Besar" },
];

const getUnitMultiplier = (unit) =>
  ["kg", "kilogram"].includes(
    String(unit || "")
      .trim()
      .toLowerCase(),
  )
    ? 1000
    : 1;

const formatGram = (amount) =>
  `${new Intl.NumberFormat("id-ID").format(Math.max(0, Number(amount) || 0))} gr`;

function normalizeSizeKey(size) {
  return (
    SIZE_ALIASES[
      String(size || "")
        .trim()
        .toUpperCase()
    ] || ""
  );
}

function formatSizeLabel(size) {
  const key = normalizeSizeKey(size);
  if (key) return SIZE_LABELS[key];
  if (!size || size === "-") return "";
  return size;
}

function getLocalTodayStr() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function readSyncedProducts() {
  try {
    const raw = localStorage.getItem(SYNCED_PRODUCTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.map((p) => ({
          ...p,
          price: Number(p.price) || 0,
          takaranGram: Number(p.takaranGram) || 0,
        }))
      : [];
  } catch {
    return [];
  }
}

export default function Kasir() {
  const { showToast } = useToast();
  const [products, setProducts] = useState(readSyncedProducts);
  const [isLoadingProducts, setIsLoadingProducts] = useState(
    () => readSyncedProducts().length === 0,
  );
  const [totalActiveGram, setTotalActiveGram] = useState(null);
  const [isLoadingStock, setIsLoadingStock] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState("");
  const [filterSize, setFilterSize] = useState("all");

  const loadProductsFromApi = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setIsLoadingProducts(true);
      setIsLoadingStock(true);
    }
    setLoadError("");
    try {
      const [itemResponse, productResponse, expiryResponse] = await Promise.all(
        [
          inventoryApi.getItems(),
          inventoryApi.getProducts(),
          inventoryApi.getExpiryReport().catch((err) => {
            console.error("Gagal ambil stok cincau:", err);
            return null;
          }),
        ],
      );

      const cincau = (itemResponse?.inventoryItems || []).find((item) =>
        item.name.toLowerCase().includes("cincau"),
      );
      const multiplier = getUnitMultiplier(cincau?.unit);

      const mappedProducts = (productResponse?.products || [])
        .map((product) => {
          const cincauRecipe = cincau
            ? (product.recipes || []).find(
                (recipe) => recipe.inventoryItemId === cincau.id,
              )
            : (product.recipes || [])[0];
          const takaranGram = Math.round(
            (Number(cincauRecipe?.quantity) || 0) * multiplier,
          );
          return {
            ...product,
            id: product.id,
            price: Number(product.price) || 0,
            size: formatSizeLabel(product.size) || "-",
            takaranGram,
            status: product.isActive ? "Aktif" : "Nonaktif",
          };
        })
        .filter((p) => p.isActive && p.takaranGram > 0);

      setProducts(mappedProducts);
      localStorage.setItem(SYNCED_PRODUCTS_KEY, JSON.stringify(mappedProducts));

      if (expiryResponse) {
        if (!cincau) {
          setTotalActiveGram(0);
        } else {
          const todayStr = getLocalTodayStr();
          const stockReport = (expiryResponse?.items || []).find(
            (item) => item.inventoryItemId === cincau.id,
          );
          const activeGr = (stockReport?.batches || []).reduce((sum, batch) => {
            const qty = Math.round(
              Number(batch.quantityRemaining) * multiplier,
            );
            const expDate = batch.expiresAt ? batch.expiresAt.slice(0, 10) : "";
            const isValid =
              qty > 0 &&
              batch.status !== "EXPIRED" &&
              (!expDate || expDate >= todayStr);
            return isValid ? sum + qty : sum;
          }, 0);
          setTotalActiveGram(activeGr);
        }
      }
    } catch (error) {
      if (!silent) {
        setLoadError(
          error?.message || "Gagal memuat katalog menu dari server.",
        );
      }
    } finally {
      setIsLoadingStock(false);
      if (!silent) {
        setIsLoadingProducts(false);
      }
    }
  }, []);

  useEffect(() => {
    loadProductsFromApi({ silent: readSyncedProducts().length > 0 });

    const handleStorage = (e) => {
      if (e.key === SYNCED_PRODUCTS_KEY || e.key === null) {
        setProducts(readSyncedProducts());
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [loadProductsFromApi]);

  const filteredProducts = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return products.filter((p) => {
      const sizeKey = normalizeSizeKey(p.size);
      const matchSize = filterSize === "all" || sizeKey === filterSize;
      const matchSearch =
        !keyword ||
        p.name.toLowerCase().includes(keyword) ||
        formatSizeLabel(p.size).toLowerCase().includes(keyword);
      return matchSize && matchSearch;
    });
  }, [products, search, filterSize]);

  const groupedSections = useMemo(() => {
    const visibleSections =
      filterSize === "all"
        ? SIZE_SECTIONS
        : SIZE_SECTIONS.filter((s) => s.key === filterSize);

    return visibleSections.map((section) => ({
      ...section,
      items: filteredProducts.filter(
        (p) => normalizeSizeKey(p.size) === section.key,
      ),
    }));
  }, [filteredProducts, filterSize]);

  const cartUsedGram = useMemo(() => {
    return cart.reduce((sum, item) => {
      const prod = products.find((p) => p.id === item.productId);
      return sum + (prod ? prod.takaranGram * item.qty : 0);
    }, 0);
  }, [cart, products]);

  const isOutOfStock = totalActiveGram !== null && totalActiveGram <= 0;
  const isStockShort =
    totalActiveGram !== null &&
    cartUsedGram > 0 &&
    cartUsedGram > totalActiveGram;
  const stockBadgeClass =
    totalActiveGram === null
      ? "bg-surface-card border-border-main text-slate-600"
      : isOutOfStock || isStockShort
        ? "bg-danger-bg border-danger-border text-danger-text"
        : totalActiveGram <= 1000
          ? "bg-badge-warning-bg border-badge-warning-border text-badge-warning-text"
          : "bg-badge-tunai-bg border-border-main text-badge-tunai-text";

  const handleSelectProduct = (product) => {
    if (cart.some((c) => c.productId === product.id)) return;
    setCart((prev) => [...prev, { productId: product.id, qty: 1 }]);
  };

  const handleUpdateQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.productId === productId ? { ...c, qty: c.qty + delta } : c,
        )
        .filter((c) => c.qty > 0),
    );
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const cartDetails = useMemo(() => {
    return cart
      .map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) return null;
        return {
          ...prod,
          qty: item.qty,
          subtotal: prod.price * item.qty,
          subtotalGram: prod.takaranGram * item.qty,
        };
      })
      .filter(Boolean);
  }, [cart, products]);

  const handleCheckout = async (payload) => {
    setIsSubmitting(true);
    try {
      const response = await transactionApi.create({
        items: payload.items.map((item) => ({
          productId: item.id,
          quantity: item.qty,
        })),
        amountPaid: payload.cashReceived,
        paymentMethod: payload.paymentMethod === "QRIS" ? "CASHLESS" : "CASH",
      });

      if (response?.transaction?.id) {
        const now = new Date();
        const todayStr = getLocalTodayStr();

        let prev = [];
        try {
          const parsed = JSON.parse(
            localStorage.getItem(SHIFT_TRX_KEY) || "[]",
          );
          prev = Array.isArray(parsed)
            ? parsed.filter((trx) => trx.date === todayStr)
            : [];
        } catch {
          prev = [];
        }

        const newRecord = {
          id: response.transaction.id,
          date: todayStr,
          time: new Intl.DateTimeFormat("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }).format(now),
          itemsSummary: payload.items
            .map((item) => {
              const sizeText = formatSizeLabel(item.size);
              return `${item.qty}x ${item.name}${sizeText ? ` (${sizeText})` : ""}`;
            })
            .join(", "),
          totalGram: payload.items.reduce(
            (sum, item) => sum + item.takaranGram * item.qty,
            0,
          ),
          method: payload.paymentMethod === "QRIS" ? "QRIS" : "TUNAI",
          total: Number(response.transaction.totalPrice) || payload.totalBill,
          recapped: false,
        };

        localStorage.setItem(
          SHIFT_TRX_KEY,
          JSON.stringify([newRecord, ...prev]),
        );
        window.dispatchEvent(new Event("storage"));
      }

      setCart([]);
      loadProductsFromApi({ silent: true });
      showToast("Transaksi berhasil disimpan dan stok diperbarui server.");
      return true;
    } catch (error) {
      showToast(error?.message || "Transaksi gagal disimpan.", "error");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="space-y-4 lg:space-y-4">
      <HeaderHalaman
        title="Kasir Penjualan"
        subtitle="Pilih menu di panel kiri lalu selesaikan pembayaran di panel kanan"
      >
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold tabular-nums w-fit shrink-0 shadow-2xs ${stockBadgeClass}`}
        >
          <LuPackage className="w-4 h-4 shrink-0" />
          <span className="font-medium opacity-80">Sisa Cincau:</span>
          <span>
            {totalActiveGram === null
              ? isLoadingStock
                ? "Memuat..."
                : "-"
              : formatGram(totalActiveGram)}
          </span>
        </div>
      </HeaderHalaman>

      {loadError && (
        <p
          role="alert"
          className="rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger-text"
        >
          {loadError}
        </p>
      )}

      {/* Aside Kiri (Daftar Menu) & Aside Kanan (Pesanan & Pembayaran) */}
      <div className="flex flex-col lg:flex-row gap-4 lg:gap-5 items-start">
        <aside className="w-full lg:flex-1 min-w-0 bg-white rounded-2xl p-3.5 sm:p-4 lg:p-4 border border-border-main shadow-2xs space-y-4">
          <FilterSearch
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari nama minuman atau ukuran..."
            filters={[
              {
                key: "size",
                value: filterSize,
                onChange: setFilterSize,
                options: [
                  { value: "all", label: "Semua Ukuran" },
                  { value: "SMALL", label: "Kecil" },
                  { value: "MEDIUM", label: "Sedang" },
                  { value: "LARGE", label: "Besar" },
                ],
              },
            ]}
          />

          {isLoadingProducts && products.length === 0 ? (
            <div className="py-8 px-4 rounded-xl bg-surface-card border border-dashed border-border-main text-center text-xs text-slate-400">
              Memuat katalog menu dari server...
            </div>
          ) : products.length === 0 ? (
            <div className="py-8 px-4 rounded-xl bg-surface-card border border-dashed border-border-main text-center text-xs text-slate-400">
              Belum ada menu aktif yang tersedia di server.
            </div>
          ) : (
            <div className="space-y-4">
              {groupedSections.map((section) => (
                <div key={section.key} className="space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-bold text-slate-800">
                      Ukuran {section.label}
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {section.items.length} menu
                    </span>
                  </div>

                  {section.items.length === 0 ? (
                    <div className="py-4 px-3 rounded-xl bg-surface-card border border-dashed border-border-main text-center text-[11px] text-slate-400">
                      Belum ada menu ukuran {section.label.toLowerCase()}.
                    </div>
                  ) : (
                    <div className="flex items-stretch gap-2.5 lg:gap-3 overflow-x-auto pb-2 snap-x snap-mandatory">
                      {section.items.map((product) => (
                        <MenuCard
                          key={product.id}
                          product={product}
                          isSelected={cart.some(
                            (item) => item.productId === product.id,
                          )}
                          onSelect={handleSelectProduct}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </aside>

        <aside className="w-full lg:w-96 xl:w-[410px] shrink-0 lg:sticky lg:top-4 min-w-0">
          <PesananPembayaran
            cartDetails={cartDetails}
            cartUsedGram={cartUsedGram}
            isSubmitting={isSubmitting}
            onUpdateQty={handleUpdateQty}
            onClearCart={handleClearCart}
            onCheckout={handleCheckout}
          />
        </aside>
      </div>
    </section>
  );
}
