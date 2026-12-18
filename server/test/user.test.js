import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'

import createUserRouter from '../src/routes/user.routes.js'
import errorHandler from '../src/middlewares/errorHandler.js'

function createTestApi({ role = 'admin', actorUserId = 1 } = {}) {
  const records = {
    users: [
      {
        id: 1,
        name: 'Admin Utama',
        email: 'admin@example.com',
        password: 'hash',
        role: 'ADMIN',
        isActive: true,
        advancedModeEnabled: false,
        createdAt: new Date().toISOString(),
      },
    ],
    refreshTokens: [{ id: 1, userId: 2, revokedAt: null }],
  }

  const makeModel = (collection) => {
    const createQuery = (criteriaList = []) => {
      const matches = () =>
        collection.filter((record) =>
          criteriaList.every((criteria) =>
            Object.entries(criteria).every(([k, v]) => record[k] === v),
          ),
        )
      const query = {
        where: (criteria) => createQuery([...criteriaList, criteria]),
        orderBy: () => query,
        forNoKeyUpdate: () => query,
        first: async () => (matches()[0] ? { ...matches()[0] } : null),
        all: async () => matches().map((record) => ({ ...record })),
        update: async (data) => {
          for (const record of matches()) Object.assign(record, data)
        },
      }
      return query
    }

    return {
      where: (criteria) => createQuery([criteria]),
      orderBy: () => createQuery([]),
      create: async (data) => {
        const record = {
          id: collection.reduce((max, r) => Math.max(max, r.id), 0) + 1,
          createdAt: new Date().toISOString(),
          ...data,
        }
        collection.push(record)
        return { ...record }
      },
    }
  }

  const db = {
    orm: {
      public: {
        User: makeModel(records.users),
        RefreshToken: makeModel(records.refreshTokens),
      },
    },
    transaction: async (callback) => callback(db),
  }

  const app = express()
  app.use(express.json())
  app.use(
    '/api/users',
    createUserRouter({
      getDb: async () => db,
      authenticateAccessToken: async () => ({
        id: actorUserId,
        email: 'admin@example.com',
        name: 'Admin Utama',
        role,
        advancedModeEnabled: false,
      }),
    }),
  )
  app.use(errorHandler)

  const server = app.listen(0)
  return {
    records,
    server,
    ready: once(server, 'listening'),
    baseUrl: () => `http://127.0.0.1:${server.address().port}/api/users`,
  }
}

test('admin can list, create, update, and deactivate employee and admin accounts', async (t) => {
  const api = createTestApi({ role: 'admin', actorUserId: 1 })
  await api.ready
  t.after(() => new Promise((resolve) => api.server.close(resolve)))

  const createResponse = await fetch(api.baseUrl(), {
    method: 'POST',
    headers: {
      Authorization: 'Bearer test-token',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Pegawai Baru',
      email: 'pegawai@example.com',
      password: 'password-1234',
      role: 'employee',
      advancedModeEnabled: true,
    }),
  })
  assert.equal(createResponse.status, 201)
  const created = (await createResponse.json()).user
  assert.equal(created.role, 'employee')
  assert.equal(created.advancedModeEnabled, true)

  const listResponse = await fetch(`${api.baseUrl()}?role=employee`, {
    headers: { Authorization: 'Bearer test-token' },
  })
  assert.equal(listResponse.status, 200)
  const listed = (await listResponse.json()).users
  assert.equal(listed.length, 1)
  assert.equal(listed[0].email, 'pegawai@example.com')

  const updateResponse = await fetch(`${api.baseUrl()}/${created.id}`, {
    method: 'PATCH',
    headers: {
      Authorization: 'Bearer test-token',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Admin Kedua',
      role: 'admin',
    }),
  })
  assert.equal(updateResponse.status, 200)
  const updated = (await updateResponse.json()).user
  assert.equal(updated.role, 'admin')
  assert.equal(updated.name, 'Admin Kedua')
  assert.ok(api.records.refreshTokens[0].revokedAt instanceof Date)

  const selfDeleteResponse = await fetch(`${api.baseUrl()}/1`, {
    method: 'DELETE',
    headers: { Authorization: 'Bearer test-token' },
  })
  assert.equal(selfDeleteResponse.status, 409)

  const deleteResponse = await fetch(`${api.baseUrl()}/${created.id}`, {
    method: 'DELETE',
    headers: { Authorization: 'Bearer test-token' },
  })
  assert.equal(deleteResponse.status, 204)
  assert.equal(api.records.users[1].isActive, false)
})

test('non-admin cannot access user management endpoints', async (t) => {
  const api = createTestApi({ role: 'employee', actorUserId: 2 })
  await api.ready
  t.after(() => new Promise((resolve) => api.server.close(resolve)))

  const response = await fetch(api.baseUrl(), {
    headers: { Authorization: 'Bearer test-token' },
  })
  assert.equal(response.status, 403)
})
