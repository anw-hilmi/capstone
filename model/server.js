import dotenv from "dotenv";
dotenv.config({ override: true });

import express from "express";
import cors from "cors";
import forecastRoutes from "./src/routes/forecastRoutes.js";
import genaiRoutes from "./src/routes/genaiRoutes.js";
import { loadForecastModel } from "./src/services/forecastService.js";
import recapRoutes from "./src/routes/recapRoutes.js";
import errorMiddleware from "./src/middlewares/errorMiddleware.js";

const app = express();
app.use(cors());
app.use(express.json());

app.use("/api", forecastRoutes); // POST /api/predict (angka ONNX saja)
app.use("/api/ai", genaiRoutes); // POST /api/ai/insight (angka ONNX + narasi Groq)
app.use("/api/recaps", recapRoutes);
app.use(errorMiddleware);

const PORT = process.env.PORT || 3001;

if (process.env.NODE_ENV !== "production") {
  loadForecastModel()
    .then(() => {
      app.listen(PORT, () =>
        console.log(`Server berjalan di http://localhost:${PORT}`),
      );
    })
    .catch((err) => {
      console.error("Gagal memuat model ONNX:", err);
      process.exit(1);
    });
} else {
  loadForecastModel().catch((err) =>
    console.error("Gagal memuat model ONNX:", err),
  );
}

export default app;
