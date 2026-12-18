import response from "../utils/response.js";
import { ClientError } from "../exceptions/index.js";

const errorMiddleware = (err, req, res, next) => {
  if (err instanceof ClientError) {
    return response(res, err.statusCode, err.message, null);
  }

  if (err.isJoi) {
    return response(res, 400, err.details[0].message, null);
  }

  const status = err.statusCode || err.status || 500;
  if (status >= 500) {
    console.error("Unhandled API error:", {
      method: req.method,
      path: req.originalUrl,
      error: err,
    });
    return response(
      res,
      500,
      "Terjadi kesalahan internal. Silakan coba lagi.",
      null,
    );
  }

  return response(res, status, err.message || "Permintaan tidak valid", null);
};

export default errorMiddleware;
