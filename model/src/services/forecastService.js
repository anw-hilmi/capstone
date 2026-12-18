import * as ort from "onnxruntime-node";
import path from "path";
import { fileURLToPath } from "url";
import { fetchBmkgDaily } from "./bmkgService.js";
import { buildFeatures } from "../utils/featureBuilder.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let session;

export async function loadForecastModel() {
  const modelPath = path.join(
    __dirname,
    "../../models/final_cincau_demand_model.onnx",
  );
  session = await ort.InferenceSession.create(modelPath);
  console.log("Model ONNX berhasil dimuat.");
}

export async function predictDemand({ tanggal, is_academic_holiday } = {}) {
  if (!session) {
    const err = new Error("Model ONNX belum siap.");
    err.status = 503;
    throw err;
  }
  if (!tanggal) {
    const err = new Error("Tanggal wajib diisi (format YYYY-MM-DD).");
    err.status = 400;
    throw err;
  }
  if (is_academic_holiday === undefined || is_academic_holiday === null) {
    const err = new Error(
      "Status libur akademik (is_academic_holiday) wajib diisi.",
    );
    err.status = 400;
    throw err;
  }

  const weatherDaily = await fetchBmkgDaily();
  const { vector, weatherInfo } = buildFeatures(
    tanggal,
    weatherDaily,
    is_academic_holiday,
  );

  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  const inputTensor = new ort.Tensor("float32", Float32Array.from(vector), [
    1,
    vector.length,
  ]);
  const results = await session.run({ [inputName]: inputTensor });

  const predRaw = Math.max(0, Number(results[outputName].data[0]));
  const predRounded = Math.floor(predRaw + 0.5);

  return {
    tanggal,
    is_academic_holiday: vector[6],
    predicted_cincau_grams_raw: Number(predRaw.toFixed(2)),
    predicted_cincau_grams_rounded: predRounded,
    unit: "gram cincau",
    ...weatherInfo,
  };
}
