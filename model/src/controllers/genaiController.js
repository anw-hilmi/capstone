import { predictDemand } from "../services/forecastService.js";
import { generateForecastInsight } from "../services/genaiService.js";

export async function handleInsight(req, res) {
  try {
    // 1. Jalankan prediksi ONNX dulu (wajib tanggal & is_academic_holiday)
    const forecastResult = await predictDemand(req.body || {});
    // 2. Kirim hasil prediksi ke Groq untuk dibuatkan insight
    const result = await generateForecastInsight(forecastResult);
    res.json(result);
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: err.message });
  }
}
