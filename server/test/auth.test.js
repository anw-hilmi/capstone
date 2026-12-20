import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";

import createAuthRouter from "../src/routes/auth.routes.js";
import errorHandler from "../src/middlewares/errorHandler.js";
import { hashPassword, verifyPassword } from "../src/security/password.js";
import { signAccessToken } from "../src/security/token.js";

const ACCESS_TEST_SECRET =
  "test-secret-with-at-least-sixty-four-characters-for-hs512-validation";
const REFRESH_TEST_SECRET =
  "another-secret-with-at-least-sixty-four-characters-for-hs512-validation";

async function createTestApi({
  failRefreshTokenCreate = false,
  failRefreshTokenUpdate = false,
} = {}) {
  const users = [];
  const refreshTokens = [];

  function makeModel(records, { failCreate = false, failUpdate = false } = {}) {
    return {
      where(criteria) {
        const matches = () =>
          records.filter((record) =>
            Object.entries(criteria).every(
              ([key, value]) => record[key] === value,
            ),
          );
        const query = {
          first: async () => matches()[0] || null,
          forUpdate: () => query,
          forNoKeyUpdate: () => query,
          update: async (data) => {
            if (failUpdate) {
              throw new Error("Simulated refresh-token update failure");
            }

            for (const record of matches()) Object.assign(record, data);
          },
        };
        return query;
      },

      first: async ({ id }) =>
        records.find((record) => record.id === id) || null,
      create: async (data) => {
        if (failCreate)
          throw new Error("Simulated refresh-token insert failure");

        const record = {
          id: records.length + 1,
          advancedModeEnabled: false,
          revokedAt: null,
          ...data,
        };
        records.push(record);
        return record;
      },
    };
  }

  const db = {
    orm: {
      public: {
        User: makeModel(users),
        RefreshToken: makeModel(refreshTokens, {
          failCreate: failRefreshTokenCreate,
          failUpdate: failRefreshTokenUpdate,
        }),
      },
    },
    transaction: async (callback) => {
      const usersBefore = users.map((user) => ({ ...user }));
      const refreshTokensBefore = refreshTokens.map((token) => ({ ...token }));

      try {
        return await callback(db);
      } catch (error) {
        users.splice(0, users.length, ...usersBefore);
        refreshTokens.splice(0, refreshTokens.length, ...refreshTokensBefore);
        throw error;
      }
    },
  };
  const app = express();

  app.use(express.json());
  app.use(
    "/api/auth",
    createAuthRouter({
      getDb: async () => db,
      getAccessSecret: () => ACCESS_TEST_SECRET,
      getRefreshSecret: () => REFRESH_TEST_SECRET,
    }),
  );
  app.use(errorHandler);

  const server = app.listen(0);
  await once(server, "listening");

  return {
    users,
    refreshTokens,
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}/api/auth`,
  };
}

function refreshCookie(response) {
  const setCookie = response.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  return setCookie.split(";")[0];
}

test("registers employees, logs in, and serves the authenticated profile", async (t) => {
  const api = await createTestApi();
  t.after(() => new Promise((resolve) => api.server.close(resolve)));

  const registration = await fetch(`${api.baseUrl}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Alex",
      email: "ALEX@example.com",
      password: "valid-password",
      role: "ADMIN",
    }),
  });

  assert.equal(registration.status, 201);
  const registered = await registration.json();
  assert.equal(registered.user.role, "employee");
  assert.equal(registered.user.email, "alex@example.com");
  assert.equal(registered.user.name, "Alex");
  assert.equal("password" in registered.user, false);
  assert.equal(api.users[0].role, "USER");
  assert.match(api.users[0].password, /^\$argon2id\$/);
  assert.equal(
    JSON.parse(Buffer.from(registered.accessToken.split(".")[0], "base64url"))
      .alg,
    "HS512",
  );
  const firstRefreshCookie = refreshCookie(registration);
  assert.equal(api.refreshTokens.length, 1);

  const duplicate = await fetch(`${api.baseUrl}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "alex@example.com",
      password: "valid-password",
    }),
  });
  assert.equal(duplicate.status, 409);

  const invalidLogin = await fetch(`${api.baseUrl}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "alex@example.com",
      password: "incorrect-password",
    }),
  });
  assert.equal(invalidLogin.status, 401);

  const login = await fetch(`${api.baseUrl}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "alex@example.com",
      password: "valid-password",
    }),
  });
  assert.equal(login.status, 200);
  const session = await login.json();
  refreshCookie(login);
  assert.equal(api.refreshTokens.length, 2);

  const profile = await fetch(`${api.baseUrl}/me`, {
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });
  assert.equal(profile.status, 200);
  assert.deepEqual((await profile.json()).user, registered.user);

  const unauthorized = await fetch(`${api.baseUrl}/me`, {
    headers: { Authorization: "Bearer not-a-valid-token" },
  });
  assert.equal(unauthorized.status, 401);

  const refresh = await fetch(`${api.baseUrl}/refresh`, {
    method: "POST",
    headers: { Cookie: firstRefreshCookie },
  });
  assert.equal(refresh.status, 200);
  const refreshedSession = await refresh.json();
  assert.equal(refreshedSession.user.id, registered.user.id);
  const rotatedCookie = refreshCookie(refresh);
  assert.notEqual(rotatedCookie, firstRefreshCookie);
  assert.equal(api.refreshTokens.length, 3);
  assert.ok(api.refreshTokens[0].revokedAt);

  const replay = await fetch(`${api.baseUrl}/refresh`, {
    method: "POST",
    headers: { Cookie: firstRefreshCookie },
  });
  assert.equal(replay.status, 401);
  assert.equal(api.refreshTokens.filter((token) => !token.revokedAt).length, 0);

  const logout = await fetch(`${api.baseUrl}/logout`, {
    method: "POST",
    headers: { Cookie: rotatedCookie },
  });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get("set-cookie"), /Expires=Thu, 01 Jan 1970/i);

  const revokedRefresh = await fetch(`${api.baseUrl}/refresh`, {
    method: "POST",
    headers: { Cookie: rotatedCookie },
  });
  assert.equal(revokedRefresh.status, 401);

  api.users.push({
    id: 2,
    email: "admin@example.com",
    name: "Admin",
    password: await hashPassword("admin-password"),
    role: "ADMIN",
    isActive: true,
    advancedModeEnabled: false,
  });

  const employeeCannotUseAdminLogin = await fetch(
    `${api.baseUrl}/login-admin`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "alex@example.com",
        password: "valid-password",
      }),
    },
  );
  assert.equal(employeeCannotUseAdminLogin.status, 401);

  const adminCannotUseEmployeeLogin = await fetch(`${api.baseUrl}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "admin@example.com",
      password: "admin-password",
    }),
  });
  assert.equal(adminCannotUseEmployeeLogin.status, 401);

  const adminLogin = await fetch(`${api.baseUrl}/login-admin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "admin@example.com",
      password: "admin-password",
    }),
  });
  assert.equal(adminLogin.status, 200);
  assert.equal((await adminLogin.json()).user.role, "admin");

  const adminProfile = await fetch(`${api.baseUrl}/me`, {
    headers: {
      Authorization: `Bearer ${signAccessToken(2, ACCESS_TEST_SECRET)}`,
    },
  });
  assert.equal(adminProfile.status, 200);
  assert.equal((await adminProfile.json()).user.role, "admin");
});

test("forgot-password response does not reveal whether an account exists", async (t) => {
  const api = await createTestApi();
  t.after(() => new Promise((resolve) => api.server.close(resolve)));

  const request = (email) =>
    fetch(`${api.baseUrl}/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });

  const existing = await request("known@example.com");
  const unknown = await request("unknown@example.com");

  assert.equal(existing.status, 202);
  assert.equal(unknown.status, 202);
  assert.deepEqual(await existing.json(), await unknown.json());
  assert.equal(api.users.length, 0);
});

test("rejects invalid registration input before accessing the database", async (t) => {
  const api = await createTestApi();
  t.after(() => new Promise((resolve) => api.server.close(resolve)));

  const response = await fetch(`${api.baseUrl}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "invalid", password: "short" }),
  });

  assert.equal(response.status, 400);
  assert.equal((await response.json()).message, "Validation failed");
  assert.equal(api.users.length, 0);
});

test("rolls back a new account when its initial refresh token cannot be created", async (t) => {
  const api = await createTestApi({ failRefreshTokenCreate: true });
  t.after(() => new Promise((resolve) => api.server.close(resolve)));

  const response = await fetch(`${api.baseUrl}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "atomic@example.com",
      password: "valid-password",
    }),
  });

  assert.equal(response.status, 500);
  assert.equal(api.users.length, 0);
  assert.equal(api.refreshTokens.length, 0);
});

test("admins can change employee passwords and revoke employee sessions", async (t) => {
  const api = await createTestApi();
  t.after(() => new Promise((resolve) => api.server.close(resolve)));

  const userPasswordHash = await hashPassword("initial-user-password");
  const adminPasswordHash = await hashPassword("initial-admin-password");
  api.users.push(
    {
      id: 1,
      email: "user@example.com",
      name: "User",
      password: userPasswordHash,
      role: "USER",
      isActive: true,
      advancedModeEnabled: false,
    },
    {
      id: 2,
      email: "admin@example.com",
      name: "Admin",
      password: adminPasswordHash,
      role: "ADMIN",
      isActive: true,
      advancedModeEnabled: false,
    },
  );

  const login = async (endpoint, email, password) => {
    const response = await fetch(`${api.baseUrl}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(response.status, 200);
    return refreshCookie(response);
  };
  const adminCookie = await login(
    "/login-admin",
    "admin@example.com",
    "initial-admin-password",
  );

  const employeeLogin = async () => {
    const response = await fetch(`${api.baseUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "user@example.com",
        password: "initial-user-password",
      }),
    });
    assert.equal(response.status, 200);
    return refreshCookie(response);
  };
  const employeeCookies = [await employeeLogin(), await employeeLogin()];

  const changePassword = (requesterId, body) =>
    fetch(`${api.baseUrl}/change-password`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${signAccessToken(requesterId, ACCESS_TEST_SECRET)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

  const employeeAttempt = await changePassword(1, {
    userId: 1,
    newPassword: "replacement-user-password",
  });
  assert.equal(employeeAttempt.status, 403);
  assert.equal(api.users[0].password, userPasswordHash);

  const adminTargetAttempt = await changePassword(2, {
    userId: 2,
    newPassword: "replacement-admin-password",
  });
  assert.equal(adminTargetAttempt.status, 404);
  assert.equal(api.users[1].password, adminPasswordHash);

  const missingTarget = await changePassword(2, {
    userId: 999,
    newPassword: "replacement-user-password",
  });
  assert.equal(missingTarget.status, 404);

  const adminAttempt = await changePassword(2, {
    userId: 1,
    newPassword: "replacement-user-password",
  });
  assert.equal(adminAttempt.status, 204);
  assert.equal(adminAttempt.headers.get("set-cookie"), null);
  assert.notEqual(api.users[0].password, userPasswordHash);
  assert.equal(
    await verifyPassword("replacement-user-password", api.users[0].password),
    true,
  );
  assert.equal(
    api.refreshTokens.filter((token) => token.userId === 1 && !token.revokedAt)
      .length,
    0,
  );

  for (const cookie of employeeCookies) {
    const refresh = await fetch(`${api.baseUrl}/refresh`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    assert.equal(refresh.status, 401);
  }

  const adminRefresh = await fetch(`${api.baseUrl}/refresh`, {
    method: "POST",
    headers: { Cookie: adminCookie },
  });
  assert.equal(adminRefresh.status, 200);
});

test("rolls back password changes if refresh-token revocation fails", async (t) => {
  const api = await createTestApi({ failRefreshTokenUpdate: true });
  t.after(() => new Promise((resolve) => api.server.close(resolve)));

  const passwordHash = await hashPassword("initial-admin-password");
  const employeePasswordHash = await hashPassword("initial-user-password");
  api.users.push(
    {
      id: 1,
      email: "admin@example.com",
      name: "Admin",
      password: passwordHash,
      role: "ADMIN",
      isActive: true,
      advancedModeEnabled: false,
    },
    {
      id: 2,
      email: "user@example.com",
      name: "User",
      password: employeePasswordHash,
      role: "USER",
      isActive: true,
      advancedModeEnabled: false,
    },
  );
  api.refreshTokens.push({
    id: 1,
    userId: 2,
    tokenHash: "stored-refresh-token-hash",
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
  });

  const response = await fetch(`${api.baseUrl}/change-password`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${signAccessToken(1, ACCESS_TEST_SECRET)}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      userId: 2,
      newPassword: "replacement-user-password",
    }),
  });

  assert.equal(response.status, 500);
  assert.equal(
    await verifyPassword("initial-user-password", api.users[1].password),
    true,
  );
  assert.equal(api.refreshTokens[0].revokedAt, null);
});

test("rejects password hashes that are not Argon2id", async (t) => {
  const api = await createTestApi();
  t.after(() => new Promise((resolve) => api.server.close(resolve)));
  api.users.push({
    id: 1,
    email: "legacy@example.com",
    name: "Legacy",
    password: "unsupported-hash-format",
    role: "USER",
    isActive: true,
    advancedModeEnabled: false,
  });

  const response = await fetch(`${api.baseUrl}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "legacy@example.com",
      password: "valid-password",
    }),
  });

  assert.equal(response.status, 401);
  assert.equal(api.refreshTokens.length, 0);
});

test("registers admin accounts and updates authenticated user profile", async (t) => {
  const api = await createTestApi();
  t.after(() => new Promise((resolve) => api.server.close(resolve)));

  const registerAdminResponse = await fetch(`${api.baseUrl}/register-admin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Owner Capcin",
      email: "owner@example.com",
      password: "admin-password-123",
    }),
  });
  assert.equal(registerAdminResponse.status, 201);
  const adminSession = await registerAdminResponse.json();
  assert.equal(adminSession.user.role, "admin");
  assert.equal(adminSession.user.name, "Owner Capcin");

  const registerUserResponse = await fetch(`${api.baseUrl}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Kasir Satu",
      email: "kasir1@example.com",
      password: "user-password-123",
    }),
  });
  assert.equal(registerUserResponse.status, 201);
  const userSession = await registerUserResponse.json();

  const conflictResponse = await fetch(`${api.baseUrl}/me`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${userSession.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: "owner@example.com" }),
  });
  assert.equal(conflictResponse.status, 409);

  const updateResponse = await fetch(`${api.baseUrl}/me`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${userSession.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: "Kasir Baru",
      email: "kasir.baru@example.com",
    }),
  });
  assert.equal(updateResponse.status, 200);
  const updatedBody = await updateResponse.json();
  assert.equal(updatedBody.user.name, "Kasir Baru");
  assert.equal(updatedBody.user.email, "kasir.baru@example.com");
});
