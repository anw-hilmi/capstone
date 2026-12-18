import "dotenv/config";
import pool from "../src/config/database.js";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const migrateUpQuery = `
  CREATE TABLE IF NOT EXISTS forecast_recaps (
    id SERIAL PRIMARY KEY,
    tanggal DATE NOT NULL UNIQUE,
    is_academic_holiday BOOLEAN NOT NULL DEFAULT FALSE,
    cuaca_prediksi VARCHAR(100),
    is_hujan BOOLEAN DEFAULT FALSE,
    bmkg_tp_sum_mm NUMERIC(10, 2) DEFAULT 0,
    predicted_grams_raw NUMERIC(10, 2) NOT NULL,
    predicted_grams_rounded INTEGER NOT NULL,
    actual_grams NUMERIC(10, 2),
    insight_ai JSONB,
    feedback TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
  );
`;

const migrateDownQuery = `
  DROP TABLE IF EXISTS forecast_recaps;
`;

export const migrateUp = () => pool.query(migrateUpQuery);
export const migrateDown = () => pool.query(migrateDownQuery);

const runMigration = async () => {
  const action = process.argv[2];

  try {
    if (action === "up") {
      await migrateUp();
      console.log("Migration UP berhasil dijalankan!");
    } else if (action === "down") {
      await migrateDown();
      console.log("Migration DOWN berhasil dijalankan!");
    } else {
      console.log(
        "Gunakan argumen 'up' atau 'down'. Contoh: node migrations/migrate.js up",
      );
      process.exitCode = 1;
    }
  } catch (error) {
    console.error("Migration gagal:", error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  runMigration();
}
