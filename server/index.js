import "dotenv/config";

import cors from "cors";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Scalar } from "@scalar/express-api-reference";
import swaggerJsdoc from "swagger-jsdoc";
import createAuthRouter from "./src/routes/auth.routes.js";
import createTransactionRouter from "./src/routes/transaction.routes.js";
import createInventoryRouter from "./src/routes/inventory.routes.js";
import createUserRouter from "./src/routes/user.routes.js";
import errorHandler from "./src/middlewares/errorHandler.js";
import configureOpenApiDoc from "./src/config/openApi.js";

const app = express();
const port = process.env.PORT || 3000;

const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);

app.use(express.json());
app.use("/api/auth", createAuthRouter());
app.use("/api/transactions", createTransactionRouter());
app.use("/api/inventory", createInventoryRouter());
app.use("/api/users", createUserRouter());

const options = configureOpenApiDoc();

const openapiSpecification = swaggerJsdoc(options);
app.get("/openapi.json", (_req, res) => {
  res.json(openapiSpecification);
});

app.use(
  "/reference",
  Scalar({
    url: "/openapi.json",
  }),
);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use(errorHandler);

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
}

export default app;
