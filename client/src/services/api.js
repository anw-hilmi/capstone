const API_BASE_URL = (import.meta.env.VITE_API_URL || "")
  .replace(/\/$/, "")
  .replace(/\/api$/, "");

let accessToken = null;
let refreshPromise = null;

export class ApiError extends Error {
  constructor(message, status, errors = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

export function setAccessToken(token) {
  accessToken = token;
}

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

export async function apiRequest(
  path,
  { method = "GET", body, auth = true, _retry = false } = {},
) {
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (auth && accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    credentials: "include",
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 401 && auth && !_retry) {
    try {
      await authApi.refresh();
      return apiRequest(path, { method, body, auth, _retry: true });
    } catch {
      setAccessToken(null);
    }
  }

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

function normalizeUser(user) {
  if (!user || !["admin", "employee"].includes(user.role)) {
    throw new Error("Respons sesi dari server tidak valid.");
  }

  return {
    ...user,
    role: user.role === "employee" ? "karyawan" : user.role,
    userName: user.name || user.email,
  };
}

function saveSession(session) {
  if (!session?.accessToken || !session.user) {
    throw new Error("Respons sesi dari server tidak valid.");
  }

  setAccessToken(session.accessToken);
  return normalizeUser(session.user);
}

export const authApi = {
  async login(email, password) {
    let session;
    try {
      session = await apiRequest("/api/auth/login", {
        method: "POST",
        auth: false,
        body: { email, password },
      });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;

      session = await apiRequest("/api/auth/login-admin", {
        method: "POST",
        auth: false,
        body: { email, password },
      });
    }

    return saveSession(session);
  },

  async register(body) {
    return apiRequest("/api/auth/register", {
      method: "POST",
      auth: false,
      body,
    });
  },

  async registerAdmin(body) {
    const session = await apiRequest("/api/auth/register-admin", {
      method: "POST",
      auth: false,
      body,
    });
    return saveSession(session);
  },

  async refresh() {
    if (!refreshPromise) {
      refreshPromise = apiRequest("/api/auth/refresh", {
        method: "POST",
        auth: false,
      })
        .then((session) => saveSession(session))
        .finally(() => {
          refreshPromise = null;
        });
    }
    return refreshPromise;
  },

  async me() {
    const data = await apiRequest("/api/auth/me");
    return normalizeUser(data.user);
  },

  async updateProfile(body) {
    const data = await apiRequest("/api/auth/me", {
      method: "PATCH",
      body,
    });
    return normalizeUser(data.user);
  },

  async changePassword(body) {
    return apiRequest("/api/auth/change-password", {
      method: "PUT",
      body,
    });
  },

  async logout() {
    try {
      await apiRequest("/api/auth/logout", { method: "POST", auth: false });
    } finally {
      setAccessToken(null);
    }
  },
};

export const userApi = {
  getUsers(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/api/users${qs ? `?${qs}` : ""}`);
  },
  createUser(body) {
    return apiRequest("/api/users", { method: "POST", body });
  },
  updateUser(userId, body) {
    return apiRequest(`/api/users/${userId}`, { method: "PATCH", body });
  },
  deleteUser(userId) {
    return apiRequest(`/api/users/${userId}`, { method: "DELETE" });
  },
};

export const inventoryApi = {
  getProducts() {
    return apiRequest("/api/inventory/products");
  },
  createProduct(body) {
    return apiRequest("/api/inventory/products", { method: "POST", body });
  },
  updateProduct(productId, body) {
    return apiRequest(`/api/inventory/products/${productId}`, {
      method: "PATCH",
      body,
    });
  },
  getItems() {
    return apiRequest("/api/inventory/items");
  },
  createItem(body) {
    return apiRequest("/api/inventory/items", { method: "POST", body });
  },
  updateItem(inventoryItemId, body) {
    return apiRequest(`/api/inventory/items/${inventoryItemId}`, {
      method: "PATCH",
      body,
    });
  },
  restock(inventoryItemId, body) {
    return apiRequest(`/api/inventory/items/${inventoryItemId}/restocks`, {
      method: "POST",
      body,
    });
  },
  discardBatch(batchId, body) {
    return apiRequest(`/api/inventory/batches/${batchId}/waste`, {
      method: "POST",
      body,
    });
  },
  updateBatch(batchId, body) {
    return apiRequest(`/api/inventory/batches/${batchId}`, {
      method: "PATCH",
      body,
    });
  },

  getExpiryReport() {
    return apiRequest("/api/inventory/expiry");
  },
  getMovements(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/api/inventory/movements${qs ? `?${qs}` : ""}`);
  },
  getWaste(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/api/inventory/waste${qs ? `?${qs}` : ""}`);
  },

  restoreWaste(movementId, body = {}) {
    return apiRequest(`/api/inventory/waste/${movementId}/restore`, {
      method: "POST",
      body,
    });
  },
  purgeExpiredWaste() {
    return apiRequest("/api/inventory/waste/expired", { method: "DELETE" });
  },
};

export const transactionApi = {
  getTransactions() {
    return apiRequest("/api/transactions");
  },
  create(body) {
    return apiRequest("/api/transactions", { method: "POST", body });
  },
  getRecaps() {
    return apiRequest("/api/transactions/recaps");
  },
  getRecap(transactionId) {
    return apiRequest(`/api/transactions/${transactionId}/recap`);
  },
  createRecap(transactionId, body) {
    return apiRequest(`/api/transactions/${transactionId}/recap`, {
      method: "POST",
      body,
    });
  },
};
