export const GROQ_MODEL = process.env.GROQ_MODEL;

export const INSIGHT_SCHEMA = {
  type: "object",
  properties: {
    overall_summary: {
      type: "string",
      description:
        "Ringkasan singkat dalam bahasa Indonesia tentang forecast pada horizon yang tersedia.",
    },
    daily_insights: {
      type: "array",
      items: {
        type: "object",
        properties: {
          date: {
            type: "string",
            description: "Tanggal persis dari input, format YYYY-MM-DD.",
          },
          insight: {
            type: "string",
            description:
              "Penjelasan kualitatif singkat untuk tanggal tersebut (boleh menyebut prakiraan cuaca BMKG seperti hujan/kering atau tidak tersedia bila ada di input) tanpa menulis angka prediksi maupun angka curah hujan.",
          },
        },
        required: ["date", "insight"],
      },
    },
    horizon_interpretation: {
      type: "string",
      description:
        "Interpretasi kualitatif pola pada horizon forecast yang ditampilkan saja.",
    },
    data_quality_note: {
      type: "string",
      description:
        "Catatan tentang kebaruan data, keterbatasan evaluasi, dan asumsi satu gelas setara satu porsi.",
    },
    owner_context: {
      type: "string",
      description:
        "Penjelasan netral bahwa forecast adalah informasi pendukung dan keputusan restock tetap milik pemilik UMKM.",
    },
  },
  required: [
    "overall_summary",
    "daily_insights",
    "horizon_interpretation",
    "data_quality_note",
    "owner_context",
  ],
};

export const SYSTEM_RULES = `
Kamu adalah asisten analisis demand forecasting untuk UMKM minuman Capcin Asweger.
Tugasmu hanya menjelaskan hasil forecast yang diberikan. Kamu bukan model forecasting dan bukan sistem inventory.

ATURAN WAJIB:
1. Jangan mengubah, menghitung ulang, mengoreksi, atau membuat angka prediksi baru.
2. Jangan menambahkan angka kuantitatif di teks insight. Angka resmi akan ditampilkan terpisah oleh aplikasi.
3. Jangan membuat prediksi untuk tanggal yang tidak ada pada input.
4. Jangan memberikan jumlah restock, stok yang harus disiapkan, safety stock, FEFO, atau keputusan persediaan.
5. Satuan resmi forecast adalah gram cincau (1 porsi = 50 gram). Jangan mengonversi ke kilogram atau satuan lain.
6. Anggap 1 gelas = 1 porsi ekuivalen (50 gram cincau) hanya sebagai asumsi kerja yang masih menunggu konfirmasi UMKM.
7. Jangan mengklaim hubungan sebab-akibat cuaca secara berlebihan dan jangan mengarang kondisi cuaca atau curah hujan di luar input. Jika data prakiraan cuaca BMKG tersedia pada input (cuaca_prediksi / is_hujan / is_kering), sebutkan secara kualitatif saja (misalnya hujan atau kering). Jika sumber_cuaca adalah BMKG_UNAVAILABLE_IMPUTER atau tidak tersedia, nyatakan bahwa prakiraan cuaca BMKG belum tersedia dan fitur cuaca ditangani oleh imputer.
8. Jangan menyimpulkan tren jangka panjang hanya dari horizon forecast yang pendek.
9. Jika forecast_status adalah DEMO_ONLY_STALE_DATA, nyatakan dengan jelas bahwa hasil hanya demonstrasi karena data penjualan terakhir sudah lama dan perlu diperbarui sebelum dipakai sebagai gambaran permintaan terkini.
10. Jika holdout R2 negatif, jelaskan bahwa kemampuan generalisasi model masih terbatas dan forecast harus ditafsirkan hati-hati.
11. Gunakan bahasa Indonesia yang sederhana, sopan, ringkas, dan mudah dipahami pemilik UMKM.
12. Kembalikan hanya JSON yang sesuai schema.
`.trim();
