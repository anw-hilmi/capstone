import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'

import createTransactionRouter from '../src/routes/transaction.routes.js'
import errorHandler from '../src/middlewares/errorHandler.js'

function createTestApi({ role = 'employee', inventoryBatches = [] } = {}) {
  const records = {
    products: [{ id: 7, name: 'Cincau', price: '12.50', isActive: true }],
    productRecipes: [{ id: 1, productId: 7, inventoryItemId: 3, quantity: '0.25' }],
    inventoryItems: [{ id: 3, name: 'Cincau', stock: '2' }],
    inventoryBatches,
    transactions: [],
    transactionDetails: [],
    stockMovements: [],
    recaps: [],
  }
  const modelNames = {
    Product: 'products',
    ProductRecipe: 'productRecipes',
    InventoryItem: 'inventoryItems',
    InventoryBatch: 'inventoryBatches',
    Transaction: 'transactions',
    TransactionDetail: 'transactionDetails',
    StockMovement: 'stockMovements',
    DailyTransactionRecap: 'recaps',
  }
  const models = Object.fromEntries(
    Object.entries(modelNames).map(([modelName, recordName]) => {
      const collection = records[recordName]
      const createQuery = (conditions = []) => {
        const matches = () =>
          collection.filter((record) =>
            conditions.every((condition) => {
              if (typeof condition === 'object' && condition !== null) {
                return Object.entries(condition).every(
                  ([key, value]) => record[key] === value,
                )
              }

              const expression = condition(
                new Proxy(
                  {},
                  {
                    get: (_target, key) => ({
                      gt: (value) => ({ key, operator: 'gt', value }),
                      eq: (value) => ({ key, operator: 'eq', value }),
                    }),
                  },
                ),
              )
              const recordValue = record[expression.key]
              const expected =
                expression.value instanceof Date
                  ? expression.value.getTime()
                  : Number(expression.value)
              const actual =
                recordValue instanceof Date
                  ? recordValue.getTime()
                  : Number(recordValue)
              return expression.operator === 'gt'
                ? actual > expected
                : recordValue === expression.value
            }),
          )
        const query = {
          where: (criteria) => createQuery([...conditions, criteria]),
          orderBy: () => query,
          first: async () => {
            const record = matches()[0]
            return record ? { ...record } : null
          },
          all: async () => matches(),
          aggregate: async (project) =>
            project({
              sum: (field) => {
                const total = matches().reduce(
                  (sum, record) => sum + Number(record[field]),
                  0,
                )
                return total === 0 ? null : total.toString()
              },
            }),
          forNoKeyUpdate: () => query,
          update: async (data) => {
            for (const record of matches()) Object.assign(record, data)
          },
        }
        return query
      }

      return [
        modelName,
        {
          where: (criteria) => createQuery([criteria]),
          orderBy: () => createQuery([]),
          create: async (data) => {
            const record = {
              id: collection.reduce((highest, item) => Math.max(highest, item.id), 0) + 1,
              createdAt: new Date().toISOString(),
              ...data,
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
    transaction: async (callback) => {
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
    '/api/transactions',
    createTransactionRouter({
      getDb: async () => db,
      authenticateAccessToken: async (token) => {
        if (token === 'valid-token') return { id: 42, role }
        if (token === 'other-user-token') return { id: 99, role: 'employee' }
        throw new Error('Invalid token')
      },
    }),
  )
  app.use(errorHandler)
  const server = app.listen(0)

  return {
    app,
    records,
    server,
    ready: once(server, 'listening'),
  }
}

function transactionRequest(api, path, body, token = 'valid-token') {
  return fetch(`http://127.0.0.1:${api.server.address().port}/api/transactions${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
}

test('creates a transaction, decrements stock, and records its recap', async (t) => {
  const api = createTestApi()
  await api.ready
  t.after(() => new Promise((resolve) => api.server.close(resolve)))

  const response = await transactionRequest(api, '', {
    items: [{ productId: 7, quantity: 2 }],
    amountPaid: 30,
    paymentMethod: 'CASH',
    userId: 999,
  })

  assert.equal(response.status, 201)
  const { transaction } = await response.json()
  assert.equal(transaction.userId, 42)
  assert.equal(transaction.totalPrice, '25.00')
  assert.equal(transaction.changeAmount, '5.00')
  assert.equal(transaction.details[0].subtotal, '25.00')
  assert.equal(api.records.inventoryItems[0].stock, '1.5')
  assert.equal(api.records.stockMovements[0].quantity, '-0.5')

  const anotherEmployeesRecap = await transactionRequest(
    api,
    `/${transaction.id}/recap`,
    {
      actualMoneyInCash: 25,
      actualMoneyInCashless: 0,
      totalSales: 25,
      recordedCashPayment: 25,
      recordedCashlessPayment: 0,
      totalCincauSold: 2,
    },
    'other-user-token',
  )
  assert.equal(anotherEmployeesRecap.status, 404)

  const recapResponse = await transactionRequest(
    api,
    `/${transaction.id}/recap`,
    {
      actualMoneyInCash: 25,
      actualMoneyInCashless: 0,
      totalSales: 25,
      recordedCashPayment: 25,
      recordedCashlessPayment: 0,
      totalCincauSold: 2,
      note: 'Tutup kasir',
      userId: 999,
    },
  )

  assert.equal(recapResponse.status, 201)
  const { recap } = await recapResponse.json()
  assert.equal(recap.userId, 42)
  assert.equal(recap.transactionId, transaction.id)
  assert.equal(recap.totalCincauSold, '2')

  const duplicateRecap = await transactionRequest(
    api,
    `/${transaction.id}/recap`,
    {
      actualMoneyInCash: 25,
      actualMoneyInCashless: 0,
      totalSales: 25,
      recordedCashPayment: 25,
      recordedCashlessPayment: 0,
      totalCincauSold: 2,
    },
  )
  assert.equal(duplicateRecap.status, 409)
})

test('rejects invalid payment and insufficient stock without creating a transaction', async (t) => {
  const api = createTestApi()
  await api.ready
  t.after(() => new Promise((resolve) => api.server.close(resolve)))

  const invalidPayment = await transactionRequest(api, '', {
    items: [{ productId: 7, quantity: 2 }],
    amountPaid: 20,
    paymentMethod: 'CASH',
  })
  assert.equal(invalidPayment.status, 400)
  assert.equal(api.records.transactions.length, 0)

  const insufficientStock = await transactionRequest(api, '', {
    items: [{ productId: 7, quantity: 9 }],
    amountPaid: 112.5,
    paymentMethod: 'CASH',
  })
  assert.equal(insufficientStock.status, 409)
  assert.equal(api.records.transactions.length, 0)
  assert.equal(api.records.inventoryItems[0].stock, '2')
})

test('rejects transaction requests from admins', async (t) => {
  const api = createTestApi({ role: 'admin' })
  await api.ready
  t.after(() => new Promise((resolve) => api.server.close(resolve)))

  const response = await transactionRequest(api, '', {
    items: [{ productId: 7, quantity: 1 }],
    amountPaid: 12.5,
    paymentMethod: 'CASH',
  })

  assert.equal(response.status, 403)
  assert.equal(api.records.transactions.length, 0)
})

test('rejects expired stock and consumes valid batches by earliest expiry', async (t) => {
  const expiredApi = createTestApi({
    inventoryBatches: [
      {
        id: 1,
        inventoryItemId: 3,
        quantityRemaining: '2',
        expiresAt: new Date(Date.now() - 1000),
      },
    ],
  })
  await expiredApi.ready
  t.after(() => new Promise((resolve) => expiredApi.server.close(resolve)))

  const expiredResponse = await transactionRequest(expiredApi, '', {
    items: [{ productId: 7, quantity: 1 }],
    amountPaid: 12.5,
    paymentMethod: 'CASH',
  })
  assert.equal(expiredResponse.status, 409)
  assert.equal(expiredApi.records.transactions.length, 0)

  const validApi = createTestApi({
    inventoryBatches: [
      {
        id: 1,
        inventoryItemId: 3,
        quantityRemaining: '0.2',
        expiresAt: new Date(Date.now() + 60000),
      },
      {
        id: 2,
        inventoryItemId: 3,
        quantityRemaining: '1.8',
        expiresAt: new Date(Date.now() + 86400000),
      },
    ],
  })
  await validApi.ready
  t.after(() => new Promise((resolve) => validApi.server.close(resolve)))

  const validResponse = await transactionRequest(validApi, '', {
    items: [{ productId: 7, quantity: 1 }],
    amountPaid: 12.5,
    paymentMethod: 'CASH',
  })
  assert.equal(validResponse.status, 201)
  assert.equal(validApi.records.inventoryBatches[0].quantityRemaining, '0')
  assert.equal(validApi.records.inventoryBatches[1].quantityRemaining, '1.75')
  assert.equal(validApi.records.stockMovements.length, 2)
  assert.equal(validApi.records.stockMovements[0].inventoryBatchId, 1)
  assert.equal(validApi.records.stockMovements[0].quantity, '-0.2')
  assert.equal(validApi.records.stockMovements[0].stockBefore, '2')
  assert.equal(validApi.records.stockMovements[0].stockAfter, '1.8')
  assert.equal(validApi.records.stockMovements[1].stockBefore, '1.8')
  assert.equal(validApi.records.stockMovements[1].stockAfter, '1.75')
  assert.equal(
    validApi.records.stockMovements.at(-1).stockAfter,
    validApi.records.inventoryItems[0].stock,
  )

  const mismatchedApi = createTestApi({
    inventoryBatches: [
      {
        id: 1,
        inventoryItemId: 3,
        quantityRemaining: '2',
        expiresAt: new Date(Date.now() + 86400000),
      },
    ],
  })
  mismatchedApi.records.inventoryItems[0].stock = '1.5'
  await mismatchedApi.ready
  t.after(() => new Promise((resolve) => mismatchedApi.server.close(resolve)))

  const mismatchedResponse = await transactionRequest(mismatchedApi, '', {
    items: [{ productId: 7, quantity: 1 }],
    amountPaid: 12.5,
    paymentMethod: 'CASH',
  })
  assert.equal(mismatchedResponse.status, 409)
  assert.equal(mismatchedApi.records.transactions.length, 0)
})

test('lists transactions and recaps with summary for employees and admins', async (t) => {
  const employeeApi = createTestApi({ role: 'employee' })
  await employeeApi.ready
  t.after(() => new Promise((resolve) => employeeApi.server.close(resolve)))

  const txResponse = await transactionRequest(employeeApi, '', {
    items: [{ productId: 7, quantity: 2 }],
    amountPaid: 25,
    paymentMethod: 'CASH',
  })
  assert.equal(txResponse.status, 201)
  const tx = (await txResponse.json()).transaction

  const recapResponse = await transactionRequest(
    employeeApi,
    `/${tx.id}/recap`,
    {
      actualMoneyInCash: 25,
      actualMoneyInCashless: 0,
      totalSales: 25,
      recordedCashPayment: 25,
      recordedCashlessPayment: 0,
      totalCincauSold: 0.5,
      note: 'Sesuai',
    },
  )
  assert.equal(recapResponse.status, 201)

  const listTxResponse = await fetch(
    `http://127.0.0.1:${employeeApi.server.address().port}/api/transactions`,
    { headers: { Authorization: 'Bearer valid-token' } },
  )
  assert.equal(listTxResponse.status, 200)
  const listedTx = await listTxResponse.json()
  assert.equal(listedTx.transactions.length, 1)
  assert.equal(listedTx.transactions[0].recap.note, 'Sesuai')

  const listRecapsResponse = await fetch(
    `http://127.0.0.1:${employeeApi.server.address().port}/api/transactions/recaps`,
    { headers: { Authorization: 'Bearer valid-token' } },
  )
  assert.equal(listRecapsResponse.status, 200)
  const recapsBody = await listRecapsResponse.json()
  assert.equal(recapsBody.recaps.length, 1)
  assert.equal(recapsBody.summary.count, 1)
  assert.equal(recapsBody.summary.totalSales, '25.00')
  assert.equal(recapsBody.summary.totalCincauSold, '0.5')

  const getRecapResponse = await fetch(
    `http://127.0.0.1:${employeeApi.server.address().port}/api/transactions/${tx.id}/recap`,
    { headers: { Authorization: 'Bearer valid-token' } },
  )
  assert.equal(getRecapResponse.status, 200)
  assert.equal((await getRecapResponse.json()).recap.transactionId, tx.id)

  // Admin can view all recaps across users
  const adminApi = createTestApi({ role: 'admin' })
  await adminApi.ready
  t.after(() => new Promise((resolve) => adminApi.server.close(resolve)))
  adminApi.records.transactions.push({
    id: 1,
    transactionNumber: 'TX-1',
    userId: 99,
    totalPrice: '12.50',
    amountPaid: '12.50',
    changeAmount: '0.00',
    paymentMethod: 'CASH',
    status: 'COMPLETED',
    createdAt: new Date().toISOString(),
  })
  adminApi.records.recaps.push({
    id: 1,
    transactionId: 1,
    userId: 99,
    actualMoneyInCash: '12.50',
    actualMoneyInCashless: '0.00',
    totalSales: '12.50',
    recordedCashPayment: '12.50',
    recordedCashlessPayment: '0.00',
    totalCincauSold: '0.25',
    note: 'Shift 1',
    createdAt: new Date().toISOString(),
  })

  const adminRecaps = await fetch(
    `http://127.0.0.1:${adminApi.server.address().port}/api/transactions/recaps`,
    { headers: { Authorization: 'Bearer valid-token' } },
  )
  assert.equal(adminRecaps.status, 200)
  const adminBody = await adminRecaps.json()
  assert.equal(adminBody.summary.count, 1)
  assert.equal(adminBody.summary.totalSales, '12.50')
})
