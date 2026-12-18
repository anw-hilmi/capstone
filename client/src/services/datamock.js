import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export const MOCK_TODAY = "2026-11-20";
export const MOCK_STORAGE_KEY = "capcinku.mock-data.v1";
export const MOCK_SESSION_KEY = "capcinku.auth-session.v1";
export const MOCK_ADMIN_NAME = "Budi Hartono";
export const MOCK_CASHIER_NAME = "Siti Aminah";
export const MOCK_OUTLET = "Outlet UNAIR";
export const MOCK_DATE_TEXT = "Selasa, 20 November 2026";
export const SHELF_LIFE_DAYS = 3;
export const WEATHER_OPTIONS = ["Panas", "Cerah", "Mendung", "Hujan"];
export const FORECAST_DEMAND_BY_WEATHER = {
  Panas: 24750,
  Cerah: 21000,
  Mendung: 17250,
  Hujan: 12750,
};

export const INITIAL_ACCOUNTS = Array.from({ length: 13 }, (_, i) => {
  const isAdmin = i % 2 === 0 && i !== 12;
  const num = String(Math.floor(i / 2) + 1).padStart(2, "0");

  return isAdmin
    ? {
        id: `ADM-${num}`,
        username: `budi.hartono${num}`,
        password: `admin${num}`,
        role: "admin",
        email: `budi${num}@capcinku.id`,
        status: "Aktif",
      }
    : {
        id: `KRY-${num}`,
        username: `siti.aminah${num}`,
        password: `kasir${num}`,
        role: "karyawan",
        email: `siti.aminah${num}@capcinku.id`,
        status: "Aktif",
      };
});

export const INITIAL_PRODUCTS = [
  {
    id: "PRD-01",
    name: "Es Cincau",
    size: "Sedang",
    takaranGram: 150,
    price: 9000,
    status: "Aktif",
  },
  {
    id: "PRD-02",
    name: "Es Cincau Jumbo",
    size: "Besar",
    takaranGram: 200,
    price: 12000,
    status: "Aktif",
  },
  {
    id: "PRD-03",
    name: "Es Cincau Gula Aren",
    size: "Sedang",
    takaranGram: 150,
    price: 11000,
    status: "Aktif",
  },
  {
    id: "PRD-04",
    name: "Es Cincau Milo",
    size: "Sedang",
    takaranGram: 150,
    price: 13000,
    status: "Aktif",
  },
  {
    id: "PRD-05",
    name: "Es Cincau Susu",
    size: "Kecil",
    takaranGram: 100,
    price: 10000,
    status: "Aktif",
  },
  {
    id: "PRD-06",
    name: "Es Cincau Cokelat",
    size: "Sedang",
    takaranGram: 150,
    price: 12000,
    status: "Aktif",
  },
  {
    id: "PRD-07",
    name: "Es Cincau Matcha",
    size: "Sedang",
    takaranGram: 150,
    price: 13000,
    status: "Aktif",
  },
  {
    id: "PRD-08",
    name: "Es Cincau Taro",
    size: "Sedang",
    takaranGram: 150,
    price: 13000,
    status: "Aktif",
  },
  {
    id: "PRD-09",
    name: "Es Cincau Red Velvet",
    size: "Sedang",
    takaranGram: 150,
    price: 13000,
    status: "Aktif",
  },
  {
    id: "PRD-10",
    name: "Es Cincau Cappucino",
    size: "Sedang",
    takaranGram: 150,
    price: 12000,
    status: "Aktif",
  },
  {
    id: "PRD-11",
    name: "Es Cincau Kopi Aren",
    size: "Sedang",
    takaranGram: 150,
    price: 13000,
    status: "Aktif",
  },
  {
    id: "PRD-12",
    name: "Es Cincau Ori Botol",
    size: "Besar",
    takaranGram: 200,
    price: 15000,
    status: "Aktif",
  },
  {
    id: "PRD-13",
    name: "Es Cincau Aren Botol",
    size: "Besar",
    takaranGram: 200,
    price: 17000,
    status: "Aktif",
  },
  {
    id: "PRD-14",
    name: "Es Cincau Milo Botol",
    size: "Besar",
    takaranGram: 200,
    price: 18000,
    status: "Aktif",
  },
];

export const INITIAL_STOCKS = [
  {
    id: "STK-01",
    entryDate: "2026-11-16",
    expDate: "2026-11-19",
    remainingQty: 1200,
    discardedQty: 0,
    note: "Sisa stok lewat batas 3 hari",
    discardReason: "",
  },
  {
    id: "STK-02",
    entryDate: "2026-11-19",
    expDate: "2026-11-22",
    remainingQty: 3500,
    discardedQty: 0,
    note: "Sisa cincau kemarin",
    discardReason: "",
  },
  {
    id: "STK-03",
    entryDate: "2026-11-20",
    expDate: "2026-11-23",
    remainingQty: 15000,
    discardedQty: 0,
    note: "Kiriman cincau segar pagi",
    discardReason: "",
  },
  {
    id: "STK-04",
    entryDate: "2026-11-18",
    expDate: "2026-11-21",
    remainingQty: 0,
    discardedQty: 800,
    note: "Produksi 18 Nov",
    discardReason: "Kemasan bocor saat dipindahkan",
  },
];

const HARI_SINGKAT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const BULAN_SINGKAT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];
const CATATAN_SAMPLE = [
  "Uang receh kembalian aman, tidak ada selisih.",
  "Kurang Rp 5.000 salah hitung kembalian sore.",
  "Sesuai sistem.",
  "Lebih Rp 2.000 sisa uang kembalian pelanggan.",
  "Shift sore ramai mahasiswa, kas laci aman.",
  "Kurang Rp 10.000 selisih uang pecahan kecil.",
];
const SELISIH_SAMPLE = [0, -5000, 0, 2000, 0, -10000, 0];

export const INITIAL_REKAP_UANG = Array.from({ length: 15 }, (_, idx) => {
  const date = new Date(2026, 11, 8 - idx);
  const tanggal = `${HARI_SINGKAT[date.getDay()]}, ${date.getDate()} ${BULAN_SINGKAT[date.getMonth()]} ${date.getFullYear()}`;
  const kasSistem = 550000 + ((idx * 45000) % 250000);
  const diff = SELISIH_SAMPLE[idx % SELISIH_SAMPLE.length];

  return {
    id: idx + 1,
    tanggal,
    kasSistem,
    kasFisik: kasSistem + diff,
    qris: 680000 + ((idx * 55000) % 300000),
    catatan: CATATAN_SAMPLE[idx % CATATAN_SAMPLE.length],
  };
});

export const INITIAL_TRANSACTIONS = [
  {
    id: "INV-20261120-042",
    time: "14:25",
    itemsSummary: "2x Es Cincau",
    totalGram: 300,
    method: "QRIS",
    total: 18000,
  },
  {
    id: "INV-20261120-041",
    time: "14:10",
    itemsSummary: "1x Es Cincau",
    totalGram: 150,
    method: "TUNAI",
    total: 9000,
  },
  {
    id: "INV-20261120-040",
    time: "13:55",
    itemsSummary: "3x Es Cincau",
    totalGram: 450,
    method: "TUNAI",
    total: 27000,
  },
  {
    id: "INV-20261120-039",
    time: "13:30",
    itemsSummary: "1x Es Cincau",
    totalGram: 150,
    method: "QRIS",
    total: 9000,
  },
];

export const INITIAL_MOCK_DATA = {
  accounts: INITIAL_ACCOUNTS,
  products: INITIAL_PRODUCTS,
  stocks: INITIAL_STOCKS,
  transactions: INITIAL_TRANSACTIONS,
  feedback: [
    {
      status: "Sesuai",
      note: "Ramai mahasiswa selesai kelas siang hari.",
      author: MOCK_CASHIER_NAME,
    },
  ],
  dashboard: {
    growthPercent: 12,
    totalSoldGram: 24150,
    targetSoldGram: 21000,
    paymentSummary: { cash: 650000, qris: 800000, transactionCount: 42 },
    rekapUang: INITIAL_REKAP_UANG,
  },
  forecast: {
    cuaca: "Cerah",
    liburUnair: "Tidak",
    liburIts: "Tidak",
    prediction: {
      demandGram: 21000,
      restockGram: 2500,
      summary:
        "Cuaca cerah & hari kerja aktif UNAIR mendorong kenaikan permintaan es cincau +15%. Rekomendasi: siapkan 21.000–22.500 gr cincau, pastikan restock bahan baku sebelum pukul 10:00 pagi.",
    },
  },
  shift: {
    info: `${MOCK_DATE_TEXT} • Shift Pegawai: ${MOCK_CASHIER_NAME}`,
    cashierName: MOCK_CASHIER_NAME,
    actualCash: "650000",
    note: "",
    targetGram: 21000,
    summary: {
      omzet: 1450000,
      tunai: 650000,
      qris: 800000,
      totalGram: 24150,
      count: 42,
    },
  },
};

const MockDataContext = createContext(null);

function readMockData() {
  const savedData = window.localStorage.getItem(MOCK_STORAGE_KEY);
  if (savedData === null) {
    window.localStorage.setItem(
      MOCK_STORAGE_KEY,
      JSON.stringify(INITIAL_MOCK_DATA),
    );
    return INITIAL_MOCK_DATA;
  }
  const parsed = JSON.parse(savedData);
  const accounts = Array.isArray(parsed.accounts)
    ? parsed.accounts.map((acc) => {
        if (acc.password) return acc;
        const fallback = INITIAL_ACCOUNTS.find(
          (item) => item.id === acc.id || item.username === acc.username,
        );
        return {
          ...acc,
          password:
            fallback?.password ||
            (acc.role === "admin" ? "admin01" : "kasir01"),
        };
      })
    : INITIAL_ACCOUNTS;

  return {
    ...INITIAL_MOCK_DATA,
    ...parsed,
    accounts,
  };
}

export function MockDataProvider({ children }) {
  const [data, setData] = useState(readMockData);

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== MOCK_STORAGE_KEY && event.key !== null) return;
      const updatedData = readMockData();
      setData(updatedData);
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const updateData = useCallback(
    (updater) => {
      const updatedData =
        typeof updater === "function" ? updater(data) : updater;
      window.localStorage.setItem(
        MOCK_STORAGE_KEY,
        JSON.stringify(updatedData),
      );
      setData(updatedData);
      return updatedData;
    },
    [data],
  );

  return createElement(
    MockDataContext.Provider,
    { value: { data, updateData } },
    children,
  );
}

export function useMockData() {
  const context = useContext(MockDataContext);
  if (!context) {
    throw new Error("useMockData harus digunakan di dalam MockDataProvider.");
  }
  return context;
}

export function potongStokCincauFIFO(
  stocks,
  gramTerpakai,
  todayStr = MOCK_TODAY,
) {
  let sisaPotong = Number(gramTerpakai) || 0;
  if (sisaPotong <= 0) return stocks;

  const diffDays = (fromStr, toStr) => {
    const [y1, m1, d1] = fromStr.split("-").map(Number);
    const [y2, m2, d2] = toStr.split("-").map(Number);
    return Math.round(
      (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000,
    );
  };

  const sortedIds = [...stocks]
    .filter(
      (stock) =>
        stock.remainingQty > 0 && diffDays(todayStr, stock.expDate) >= 0,
    )
    .sort(
      (a, b) =>
        a.entryDate.localeCompare(b.entryDate) || a.id.localeCompare(b.id),
    )
    .map((stock) => stock.id);
  const updatedMap = new Map(stocks.map((stock) => [stock.id, { ...stock }]));

  for (const id of sortedIds) {
    if (sisaPotong <= 0) break;
    const item = updatedMap.get(id);
    const terpakai = Math.min(item.remainingQty, sisaPotong);
    item.remainingQty -= terpakai;
    sisaPotong -= terpakai;
  }

  return stocks.map((stock) => updatedMap.get(stock.id));
}
