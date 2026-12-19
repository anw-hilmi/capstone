import pool from "../config/database.js";

export async function upsertRecap({
  tanggal,
  is_academic_holiday,
  cuaca_prediksi = null,
  is_hujan = false,
  bmkg_tp_sum_mm = 0,
  predicted_grams_raw,
  predicted_grams_rounded,
  actual_grams = null,
  insight_ai = null,
  feedback = null,
}) {
  const query = `
    INSERT INTO forecast_recaps (
      tanggal,
      is_academic_holiday,
      cuaca_prediksi,
      is_hujan,
      bmkg_tp_sum_mm,
      predicted_grams_raw,
      predicted_grams_rounded,
      actual_grams,
      insight_ai,
      feedback
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    ON CONFLICT (tanggal)
    DO UPDATE SET
      is_academic_holiday = EXCLUDED.is_academic_holiday,
      cuaca_prediksi = EXCLUDED.cuaca_prediksi,
      is_hujan = EXCLUDED.is_hujan,
      bmkg_tp_sum_mm = EXCLUDED.bmkg_tp_sum_mm,
      predicted_grams_raw = EXCLUDED.predicted_grams_raw,
      predicted_grams_rounded = EXCLUDED.predicted_grams_rounded,
      actual_grams = COALESCE(EXCLUDED.actual_grams, forecast_recaps.actual_grams),
      insight_ai = COALESCE(EXCLUDED.insight_ai, forecast_recaps.insight_ai),
      feedback = COALESCE(EXCLUDED.feedback, forecast_recaps.feedback)
    RETURNING *;
  `;
  const { rows } = await pool.query(query, [
    tanggal,
    is_academic_holiday,
    cuaca_prediksi,
    is_hujan,
    bmkg_tp_sum_mm,
    predicted_grams_raw,
    predicted_grams_rounded,
    actual_grams,
    insight_ai,
    feedback,
  ]);
  return rows[0];
}

export async function findAllRecaps() {
  const query = `
    SELECT
      tanggal,
      is_academic_holiday,
      cuaca_prediksi,
      is_hujan,
      bmkg_tp_sum_mm,
      predicted_grams_raw,
      predicted_grams_rounded,
      actual_grams,
      insight_ai,
      feedback
    FROM forecast_recaps
    ORDER BY tanggal DESC;
  `;
  const { rows } = await pool.query(query);
  return rows;
}

export async function updateActualByTanggal(
  tanggal,
  actual_grams,
  feedback = null,
) {
  const query = `
    UPDATE forecast_recaps
    SET
      actual_grams = $1,
      feedback = COALESCE($2, feedback)
    WHERE tanggal = $3
    RETURNING *;
  `;
  const { rows } = await pool.query(query, [actual_grams, feedback, tanggal]);
  return rows[0] || null;
}

export async function deleteRecapByTanggal(tanggal) {
  const query = `
    DELETE FROM forecast_recaps
    WHERE tanggal = $1
    RETURNING id;
  `;
  const { rows } = await pool.query(query, [tanggal]);
  return rows[0] || null;
}
