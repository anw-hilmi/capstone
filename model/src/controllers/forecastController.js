import { predictDemand } from "../services/forecastService.js";

export async function handlePredict(req, res) {
  try {
    const result = await predictDemand(req.body || {});
    res.json(result);
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: err.message });
  }
}
