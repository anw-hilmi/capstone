export function buildFeatures(dateStr, weatherDaily, isAcademicHoliday) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));

  const dow = (dt.getUTCDay() + 6) % 7; // Senin = 0, Minggu = 6
  const month = m;
  const baseDate = Date.UTC(2024, 0, 1);
  const daysSince2024 = Math.floor((dt.getTime() - baseDate) / 86400000);

  const w = weatherDaily[dateStr];
  const isHujan = w ? w.isHujan : NaN;
  const isKering = w ? w.isKering : NaN;
  const holidayVal = Number(isAcademicHoliday) ? 1 : 0;

  return {
    vector: [
      Math.sin((2 * Math.PI * dow) / 7),
      Math.cos((2 * Math.PI * dow) / 7),
      Math.sin((2 * Math.PI * (month - 1)) / 12),
      Math.cos((2 * Math.PI * (month - 1)) / 12),
      dow >= 5 ? 1 : 0,
      daysSince2024,
      holidayVal,
      isHujan,
      isKering,
    ],
    weatherInfo: {
      bmkg_tp_sum_mm: w ? w.tpSum : null,
      cuaca_prediksi: w
        ? w.isHujan
          ? "Hujan"
          : "Kering"
        : "Tidak tersedia (imputer)",
      sumber_cuaca: w ? "BMKG_API" : "BMKG_UNAVAILABLE_IMPUTER",
      is_hujan: w ? w.isHujan : null,
      is_kering: w ? w.isKering : null,
    },
  };
}
