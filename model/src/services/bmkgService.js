import {
  BMKG_API_URL,
  BMKG_ADM4,
  RAIN_THRESHOLD_MM,
  BMKG_RAIN_CODES,
} from "../config/forecastConfig.js";

export async function fetchBmkgDaily(adm4 = BMKG_ADM4) {
  const weatherMap = {};
  try {
    const url = `${BMKG_API_URL}?adm4=${encodeURIComponent(adm4)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();

    for (const entry of payload.data || []) {
      for (const group of entry.cuaca || []) {
        const items = Array.isArray(group) ? group : [group];
        for (const slot of items) {
          if (!slot || typeof slot !== "object") continue;

          const localDt = slot.local_datetime;
          if (!localDt) continue;
          const dateKey = localDt.slice(0, 10);

          const tp = Number(slot.tp);
          const code = Number(slot.weather);
          const desc = String(slot.weather_desc || "").toLowerCase();

          const isSlotHujan =
            (!Number.isNaN(tp) && tp >= RAIN_THRESHOLD_MM) ||
            (!Number.isNaN(code) && BMKG_RAIN_CODES.has(code)) ||
            ["hujan", "rain", "shower", "thunder"].some((k) =>
              desc.includes(k),
            );

          if (!weatherMap[dateKey]) {
            weatherMap[dateKey] = { tpSum: 0, anyHujan: false };
          }
          weatherMap[dateKey].tpSum += Number.isNaN(tp) ? 0 : tp;
          if (isSlotHujan) weatherMap[dateKey].anyHujan = true;
        }
      }
    }

    const daily = {};
    for (const [k, v] of Object.entries(weatherMap)) {
      const isHujan = v.tpSum >= RAIN_THRESHOLD_MM || v.anyHujan ? 1 : 0;
      daily[k] = {
        tpSum: Number(v.tpSum.toFixed(2)),
        isHujan,
        isKering: 1 - isHujan,
      };
    }
    return daily;
  } catch (err) {
    console.warn("Gagal akses BMKG, gunakan NaN (imputer):", err.message);
    return {};
  }
}
