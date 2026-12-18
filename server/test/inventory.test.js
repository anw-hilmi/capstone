import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'

import createInventoryRouter from '../src/routes/inventory.routes.js'
import errorHandler from '../src/middlewares/errorHandler.js'

function createTestApi({ role = 'admin' } = {}) {
  const records = {
    products: [],
    productRecipes: [],
    inventoryItems: [],
    inventoryBatches: [],
    stockMovements: [],
  }
  const transactionOptions = []
  const modelNames = {
    Product: 'products',
    ProductRecipe: 'productRecipes',
    InventoryItem: 'inventoryItems',
    InventoryBatch: 'inventoryBatches',
    StockMovement: 'stockMovements',
  }
  const models = Object.fromEntries(
    Object.entries(modelNames).map(([modelName, recordName]) => {
      const collection = records[recordName]
      return [
        modelName,
        {
          where(criteria) {
            let filtered = collection.filter((record) =>
              Object.entries(criteria).every(
                ([key, value]) => record[key] === value,
              ),
            )
            const query = {
              first: async () => filtered[0] || null,
              all: async () => filtered,
              forNoKeyUpdate: () => query,
              orderBy: () => query,
              limit: () => query,
              update: async (data) => {
                for (const record of filtered) Object.assign(record, data)
                return filtered[0] || null
              },
              deleteAll: async () => {
                for (const record of filtered) {
                  collection.splice(collection.indexOf(record), 1)
                }
              },
            }
            return query
          },
          orderBy: () => ({
            all: async () => collection,
          }),
          create: async (data) => {
            const record = {
              id:
                collection.reduce(
                  (highest, item) => Math.max(highest, item.id),
                  0,
                ) + 1,
              ...(modelName === 'InventoryItem' ? { stock: '0' } : {}),
              ...(modelName === 'Product' ? { isActive: true } : {}),
              ...data,
              createdAt: new Date(),
            }
            collection.push(record)
            return record
          },
        },
      ]
    }),
  )

  const db = {
    orm: { public: models },
    transaction: async (callback, options) => {
      transactionOptions.push(options)
      const snapshots = Object.fromEntries(
        Object.entries(records).map(([name, collection]) => [
          name,
          collection.map((record) => ({ ...record })),
        ]),
      )

      try {
        return await callback(db)
      } catch (error) {
        for (const [name, collection] of Object.entries(records)) {
          collection.splice(0, collection.length, ...snapshots[name])
        }
        throw error
      }
    },
  }

  const app = express()
  app.use(express.json())
  app.use(
    '/api/inventory',
    createInventoryRouter({
      getDb: async () => db,
      authenticateAccessToken: async (token) => {
        if (token === 'valid-token') return { id: 42, role }
        throw new Error('Invalid token')
      },
    }),
  )
  app.use(errorHandler)
  const server = app.listen(0)

  return {
    records,
    server,
    ready: once(server, 'listening'),
    transactionOptions,
  }
}

function inventoryRequest(api, path, { method = 'GET', body, token = 'valid-token' } = {}) {
  return fetch(
    `http://127.0.0.1:${api.server.address().port}/api/inventory${path}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  )
}

test('creates products and recipe, records dated restocks, and reports expiry', async (t) => {
  const api = createTestApi()
  await api.ready
  t.after(() => new Promise((resolve) => api.server.close(resolve)))

  const missingBody = await inventoryRequest(api, '/items', {
    method: 'POST',
  })
  assert.equal(missingBody.status, 400)
  assert.match((await missingBody.json()).errors[0].message, /required/i)

  const itemResponse = await inventoryRequest(api, '/items', {
    method: 'POST',
    body: { name: 'Cincau', unit: 'kg', shelfLifeDays: 2 },
  })
  assert.equal(itemResponse.status, 201)
  const { inventoryItem } = await itemResponse.json()
  assert.equal(inventoryItem.stock, '0')

  const productResponse = await inventoryRequest(api, '/products', {
    method: 'POST',
    body: {
      name: 'Es Cincau',
      price: 12000,
      recipes: [{ inventoryItemId: inventoryItem.id, quantity: 0.25 }],
    },
  })
  assert.equal(productResponse.status, 201)
  const { product } = await productResponse.json()
  assert.equal(product.recipes[0].inventoryItem.name, 'Cincau')

  const productUpdate = await inventoryRequest(api, `/products/${product.id}`, {
    method: 'PATCH',
    body: {
      price: 12500,
      recipes: [{ inventoryItemId: inventoryItem.id, quantity: 0.3 }],
    },
  })
  assert.equal(productUpdate.status, 200)
  assert.equal((await productUpdate.json()).product.recipes[0].quantity, '0.3')

  const itemUpdate = await inventoryRequest(api, `/items/${inventoryItem.id}`, {
    method: 'PATCH',
    body: { name: 'Cincau jelly', shelfLifeDays: 3 },
  })
  assert.equal(itemUpdate.status, 200)

  const oldReceivedAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)
  const oldRestock = await inventoryRequest(
    api,
    `/items/${inventoryItem.id}/restocks`,
    {
      method: 'POST',
      body: { quantity: 5, receivedAt: oldReceivedAt.toISOString() },
    },
  )
  assert.equal(oldRestock.status, 201)
  const oldBatch = await oldRestock.json()
  assert.equal(oldBatch.batch.quantityRemaining, '5')
  assert.ok(new Date(oldBatch.batch.expiresAt).getTime() < Date.now())

  const validRestock = await inventoryRequest(
    api,
    `/items/${inventoryItem.id}/restocks`,
    {
      method: 'POST',
      body: { quantity: 4, expiresAt: new Date(Date.now() + 86400000).toISOString() },
    },
  )
  assert.equal(validRestock.status, 201)
  assert.equal(api.records.stockMovements.length, 2)

  const wasteResponse = await inventoryRequest(
    api,
    `/batches/${oldBatch.batch.id}/waste`,
    {
      method: 'POST',
      body: { quantity: 1, notes: 'Batch kedaluwarsa' },
    },
  )
  assert.equal(wasteResponse.status, 201)
  assert.equal((await wasteResponse.json()).movement.quantity, '-1')

  const movementResponse = await inventoryRequest(
    api,
    '/movements?type=RESTOCK&limit=2',
  )
  assert.equal(movementResponse.status, 200)
  assert.equal((await movementResponse.json()).movements.length, 2)

  const reportResponse = await inventoryRequest(api, '/expiry')
  assert.equal(reportResponse.status, 200)
  const report = await reportResponse.json()
  assert.equal(report.items[0].expiredStock, '4')
  assert.equal(report.items[0].usableStock, '4')
  assert.equal(report.items[0].notExpiredStock, '4')
  assert.equal(report.totals.expiredStock, '4')
  assert.deepEqual(api.transactionOptions.at(-1), {
    isolationLevel: 'RepeatableRead',
  })

  api.records.inventoryItems[0].stock = '10'
  const legacyReportResponse = await inventoryRequest(api, '/expiry')
  const legacyReport = await legacyReportResponse.json()
  assert.equal(legacyReport.items[0].unknownExpiryStock, '2')
  assert.equal(legacyReport.items[0].notExpiredStock, '4')

  api.records.inventoryItems[0].stock = '7'
  const mismatchedReport = await inventoryRequest(api, '/expiry')
  assert.equal(mismatchedReport.status, 409)
  api.records.inventoryItems[0].stock = '10'

  const impossibleDate = await inventoryRequest(
    api,
    `/items/${inventoryItem.id}/restocks`,
    {
      method: 'POST',
      body: { quantity: 1, receivedAt: '2025-02-31T12:00:00Z' },
    },
  )
  assert.equal(impossibleDate.status, 400)

  const noExpiry = await inventoryRequest(
    api,
    `/items/${inventoryItem.id}/restocks`,
    {
      method: 'POST',
      body: { quantity: 0.1, expiresAt: null },
    },
  )
  assert.equal(noExpiry.status, 201)
  assert.equal((await noExpiry.json()).batch.expiresAt, null)
})

test('inventory endpoints are restricted to admins and recipe updates roll back', async (t) => {
  const employeeApi = createTestApi({ role: 'employee' })
  await employeeApi.ready
  t.after(() => new Promise((resolve) => employeeApi.server.close(resolve)))

  const forbidden = await inventoryRequest(employeeApi, '/items')
  assert.equal(forbidden.status, 403)

  const adminApi = createTestApi()
  await adminApi.ready
  t.after(() => new Promise((resolve) => adminApi.server.close(resolve)))

  const invalidProduct = await inventoryRequest(adminApi, '/products', {
    method: 'POST',
    body: {
      name: 'Invalid',
      price: 100,
      recipes: [{ inventoryItemId: 99, quantity: 1 }],
    },
  })
  assert.equal(invalidProduct.status, 404)
  assert.equal(adminApi.records.products.length, 0)
})

test('supports product sizes and 30-day waste restore and purge', async (t) => {
  const api = createTestApi()
  await api.ready
  t.after(() => new Promise((resolve) => api.server.close(resolve)))

  const itemResponse = await inventoryRequest(api, '/items', {
    method: 'POST',
    body: { name: 'Cincau Hitam', unit: 'gram', shelfLifeDays: 7 },
  })
  assert.equal(itemResponse.status, 201)
  const item = (await itemResponse.json()).inventoryItem

  const productResponse = await inventoryRequest(api, '/products', {
    method: 'POST',
    body: {
      name: 'Es Cincau Gula Aren',
      size: 'LARGE',
      price: 15000,
      recipes: [{ inventoryItemId: item.id, quantity: 100 }],
    },
  })
  assert.equal(productResponse.status, 201)
  assert.equal((await productResponse.json()).product.size, 'LARGE')

  const restockResponse = await inventoryRequest(api, `/items/${item.id}/restocks`, {
    method: 'POST',
    body: { quantity: 500 },
  })
  assert.equal(restockResponse.status, 201)
  const batch = (await restockResponse.json()).batch

  const wasteResponse = await inventoryRequest(api, `/batches/${batch.id}/waste`, {
    method: 'POST',
    body: { quantity: 150, notes: 'Salah buang' },
  })
  assert.equal(wasteResponse.status, 201)
  const wasteMovement = (await wasteResponse.json()).movement
  assert.equal(api.records.inventoryItems[0].stock, '350')

  const listWasteResponse = await inventoryRequest(api, '/waste')
  assert.equal(listWasteResponse.status, 200)
  const wasteList = (await listWasteResponse.json()).waste
  assert.equal(wasteList.length, 1)
  assert.equal(wasteList[0].canRestore, true)

  const restoreResponse = await inventoryRequest(
    api,
    `/waste/${wasteMovement.id}/restore`,
    { method: 'POST', body: { notes: 'Dipulihkan kembali' } },
  )
  assert.equal(restoreResponse.status, 200)
  assert.equal(api.records.inventoryItems[0].stock, '500')
  assert.equal(api.records.inventoryBatches[0].quantityRemaining, '500')

  // Simulate an old waste movement past 30 days
  const oldDate = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString()
  api.records.stockMovements.push({
    id: 99,
    inventoryItemId: item.id,
    inventoryBatchId: batch.id,
    userId: 1,
    type: 'WASTE',
    quantity: '-50',
    stockBefore: '500',
    stockAfter: '450',
    notes: 'Expired waste',
    restoredAt: null,
    purgedAt: null,
    createdAt: oldDate,
  })

  const expiredRestore = await inventoryRequest(api, '/waste/99/restore', {
    method: 'POST',
    body: {},
  })
  assert.equal(expiredRestore.status, 409)

  const purgeResponse = await inventoryRequest(api, '/waste/expired', {
    method: 'DELETE',
  })
  assert.equal(purgeResponse.status, 200)
  assert.equal((await purgeResponse.json()).purgedCount, 1)
})
