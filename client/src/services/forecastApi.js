import { ApiError } from "./api";

const MODEL_API_BASE_URL = (import.meta.env.VITE_API_MODEL_URL || "")
  .replace(/\/$/, "")
  .replace(/\/api$/, "");

async function parseResponse(response) {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

async function modelRequest(path, { method = "GET", body } = {}) {
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");

  const response = await fetch(`${MODEL_API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const payload = await parseResponse(response);
  if (!response.ok) {
    throw new ApiError(
      payload?.message || `Permintaan gagal (${response.status}).`,
      response.status,
      payload?.errors || [],
    );
  }
  return payload;
}

export const forecastApi = {
  predict({ tanggal, is_academic_holiday }) {
    return modelRequest("/api/predict", {
      method: "POST",
      body: { tanggal, is_academic_holiday },
    });
  },
  getInsight({ tanggal, is_academic_holiday }) {
    return modelRequest("/api/ai/insight", {
      method: "POST",
      body: { tanggal, is_academic_holiday },
    });
  },
  saveRecap(body) {
    return modelRequest("/api/recaps", {
      method: "POST",
      body,
    });
  },
  getRecaps() {
    return modelRequest("/api/recaps");
  },
  updateActual(tanggal, { actual_grams, feedback = null }) {
    return modelRequest(`/api/recaps/${tanggal}`, {
      method: "PATCH",
      body: { actual_grams, feedback },
    });
  },
  deleteRecap(tanggal) {
    return modelRequest(`/api/recaps/${tanggal}`, {
      method: "DELETE",
    });
  },
};
