import {
  GROQ_MODEL,
  INSIGHT_SCHEMA,
  SYSTEM_RULES,
} from "../config/genaiConfig.js";
import {
  BMKG_API_URL,
  BMKG_ADM4,
  RAIN_THRESHOLD_MM,
  BMKG_RAIN_CODES,
} from "../config/forecastConfig.js";

function buildForecastContext(forecastResult) {
  return {
    project: "Capcin Asweger",
    outlet: "Jojoran",
    forecast_target: "daily cincau gram demand",
    unit: "gram cincau",
    working_assumption:
      "1 recorded drink equals 1 equivalent cincau portion (50 grams); this assumption is pending confirmation from the UMKM owner",
    portion_weight_grams: 50.0,
    model: "Random Forest",
    history_window: "full_history",
    forecast_horizon_rows: [
      {
        tanggal: forecastResult.tanggal,
        is_academic_holiday: forecastResult.is_academic_holiday,
        predicted_cincau_grams_raw: forecastResult.predicted_cincau_grams_raw,
        predicted_cincau_grams_rounded:
          forecastResult.predicted_cincau_grams_rounded,
        is_hujan: forecastResult.is_hujan,
        is_kering: forecastResult.is_kering,
        bmkg_tp_sum_mm: forecastResult.bmkg_tp_sum_mm,
        cuaca_prediksi: forecastResult.cuaca_prediksi,
        sumber_cuaca: forecastResult.sumber_cuaca,
      },
    ],
    forecast_pattern_on_shown_horizon:
      "hanya tersedia satu titik prediksi; tidak dapat dibandingkan antarhari",
    latest_sales_date: "2026-10-28",
    forecast_status: "DEMO_ONLY_STALE_DATA",
    holdout_r2_negative: true,
    bmkg_weather_enabled: true,
    bmkg_weather_config: {
      api_url: BMKG_API_URL,
      adm4: BMKG_ADM4,
      rain_threshold_mm: RAIN_THRESHOLD_MM,
      bmkg_rain_codes: Array.from(BMKG_RAIN_CODES),
    },
    missing_sales_record_policy:
      "Dates without supplied sales records are unknown/missing records, never zero sales.",
    business_scope:
      "Demand forecasting only. The UMKM owner independently decides restock quantities.",
  };
}

export async function generateForecastInsight(forecastResult) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    const err = new Error("GROQ_API_KEY belum diatur di .env.");
    err.status = 500;
    throw err;
  }

  const context = buildForecastContext(forecastResult);
  const prompt = `${SYSTEM_RULES}\n\nDATA FORECAST (gunakan sebagai fakta; jangan ubah):\n${JSON.stringify(
    context,
    null,
    2,
  )}`;

  const url = "https://api.groq.com/openai/v1/chat/completions";

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL,
      messages: [
        {
          role: "system",
          content:
            "Kembalikan output HANYA dalam format JSON valid sesuai skema yang diminta.",
        },
        {
          role: "user",
          content: `${prompt}\n\nSKEMA JSON WAJIB:\n${JSON.stringify(INSIGHT_SCHEMA)}`,
        },
      ],
      response_format: { type: "json_object" },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    const err = new Error(`Groq API Error (${res.status}): ${errBody}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const rawText = data.choices?.[0]?.message?.content;

  if (!rawText) {
    const err = new Error("Groq tidak mengembalikan output.");
    err.status = 502;
    throw err;
  }

  return {
    forecast: forecastResult,
    insight: JSON.parse(rawText),
  };
}
