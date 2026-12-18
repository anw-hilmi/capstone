import { randomUUID } from 'node:crypto'
import AppError from '../exceptions/AppError.js'
import {
  addDecimals,
  alignDecimals,
  decimalToString,
  parseDecimal,
  subtractDecimals,
} from '../utils/decimal.js'

function multiplyDecimal(value, multiplier) {
  return { units: value.units * BigInt(multiplier), scale: value.scale }
}

function minimumDecimal(left, right) {
  const aligned = alignDecimals(left, right)
  return aligned.left <= aligned.right ? left : right
}

function toMoneyCents(value) {
  const decimal = parseDecimal(value)
  if (decimal.units < 0n) {
    throw new AppError('Amounts must not be negative', 400)
  }

  if (decimal.scale <= 2) {
    return decimal.units * 10n ** BigInt(2 - decimal.scale)
  }

  const divisor = 10n ** BigInt(decimal.scale - 2)
  const remainder = decimal.units % divisor
  const rounded = decimal.units / divisor
  return rounded + (remainder * 2n >= divisor ? 1n : 0n)
}

function centsToString(cents) {
  const whole = cents / 100n
  const fraction = (cents % 100n).toString().padStart(2, '0')
  return `${whole}.${fraction}`
}

function isWithinDateRange(createdAt, startDate, endDate) {
  const timestamp = new Date(createdAt).getTime()
  if (startDate && timestamp < new Date(startDate).getTime()) return false
  if (endDate) {
    const end = new Date(endDate)
    if (endDate.length <= 10) {
      end.setUTCHours(23, 59, 59, 999)
    }
    if (timestamp > end.getTime()) return false
  }
  return true
}

function createTransactionService({ getDb }) {
  return {
    async createTransaction({ userId, items, amountPaid, paymentMethod }) {
      const db = await getDb()

      return db.transaction(async (tx) => {
        const products = []
        let totalCents = 0n
        const inventoryUsage = new Map()

        for (const item of [...items].sort((a, b) => a.productId - b.productId)) {
          const product = await tx.orm.public.Product
            .where({ id: item.productId, isActive: true })
            .forNoKeyUpdate()
            .first()

          if (!product) {
            throw new AppError(`Product ${item.productId} is not available`, 404)
          }

          const priceCents = toMoneyCents(product.price)
          const subtotalCents = priceCents * BigInt(item.quantity)
          totalCents += subtotalCents
          products.push({ ...item, product, priceCents, subtotalCents })

          const recipes = await tx.orm.public.ProductRecipe
            .where({ productId: product.id })
            .all()

          for (const recipe of recipes) {
            const required = multiplyDecimal(
              parseDecimal(recipe.quantity),
              item.quantity,
            )
            const current = inventoryUsage.get(recipe.inventoryItemId)
            inventoryUsage.set(
              recipe.inventoryItemId,
              current ? addDecimals(current, required) : required,
            )
          }
        }

        const paidCents = toMoneyCents(amountPaid)
        if (paidCents < totalCents) {
          throw new AppError('Payment must cover the transaction total', 400)
        }
        if (paymentMethod === 'CASHLESS' && paidCents !== totalCents) {
          throw new AppError('Cashless payment must equal the transaction total', 400)
        }

        const inventoryUpdates = []
        for (const inventoryItemId of [...inventoryUsage.keys()].sort((a, b) => a - b)) {
          const item = await tx.orm.public.InventoryItem
            .where({ id: inventoryItemId })
            .forNoKeyUpdate()
            .first()
          const required = inventoryUsage.get(inventoryItemId)

          if (!item) {
            throw new AppError('A product recipe references missing inventory', 500)
          }

          const stock = parseDecimal(item.stock)
          const batchAllocations = []
          let untrackedAllocation = { units: 0n, scale: 0 }

          if (tx.orm.public.InventoryBatch) {
            const aggregateComparison = alignDecimals(stock, required)
            if (aggregateComparison.left < aggregateComparison.right) {
              throw new AppError(`Insufficient stock for ${item.name}`, 409)
            }

            const batchCollection = tx.orm.public.InventoryBatch
              .where({ inventoryItemId })
            const aggregate = await batchCollection.aggregate((values) => ({
              total: values.sum('quantityRemaining'),
            }))
            const batchStock = parseDecimal(aggregate.total ?? '0')
            const residual = subtractDecimals(stock, batchStock)
            if (residual.units < 0n) {
              throw new AppError(
                `Batch balances exceed aggregate stock for ${item.name}; reconcile inventory`,
                409,
              )
            }
            const untrackedStock =
              residual.units > 0n ? residual : { units: 0n, scale: 0 }
            const now = new Date()
            const positiveQuantity = (batch) =>
              batch.quantityRemaining.gt('0')
            const datedBatches = await batchCollection
              .where((batch) => batch.expiresAt.gt(now))
              .where(positiveQuantity)
              .forNoKeyUpdate()
              .all()
            const undatedBatches = await batchCollection
              .where({ expiresAt: null })
              .where(positiveQuantity)
              .forNoKeyUpdate()
              .all()
            const batches = [...datedBatches, ...undatedBatches]
            const usableBatches = batches.sort((left, right) => {
              if (!left.expiresAt) return right.expiresAt ? 1 : 0
              if (!right.expiresAt) return -1
              return new Date(left.expiresAt) - new Date(right.expiresAt)
            })

            let remainingRequired = required
            for (const batch of usableBatches) {
              if (remainingRequired.units <= 0n) break
              const remaining = parseDecimal(batch.quantityRemaining)
              if (remaining.units <= 0n) continue

              const consumed = minimumDecimal(remaining, remainingRequired)
              batchAllocations.push({
                batch,
                consumed,
                quantityRemaining: subtractDecimals(remaining, consumed),
              })
              remainingRequired = subtractDecimals(remainingRequired, consumed)
            }

            if (remainingRequired.units > 0n && untrackedStock.units > 0n) {
              const untrackedAvailable = minimumDecimal(
                remainingRequired,
                untrackedStock,
              )
              untrackedAllocation = untrackedAvailable
              remainingRequired = subtractDecimals(
                remainingRequired,
                untrackedAvailable,
              )
            }

            if (remainingRequired.units > 0n) {
              throw new AppError(`Insufficient stock for ${item.name}`, 409)
            }
          } else {
            const comparison = alignDecimals(stock, required)
            if (comparison.left < comparison.right) {
              throw new AppError(`Insufficient stock for ${item.name}`, 409)
            }
          }

          inventoryUpdates.push({
            item,
            required,
            stockAfter: subtractDecimals(stock, required),
            batchAllocations,
            untrackedAllocation,
          })
        }

        const transaction = await tx.orm.public.Transaction.create({
          transactionNumber: `TRX-${randomUUID()}`,
          userId,
          totalPrice: centsToString(totalCents),
          amountPaid: centsToString(paidCents),
          changeAmount: centsToString(
            paymentMethod === 'CASH' ? paidCents - totalCents : 0n,
          ),
          paymentMethod,
          status: 'COMPLETED',
        })

        const details = []
        for (const item of products) {
          const detail = await tx.orm.public.TransactionDetail.create({
            transactionId: transaction.id,
            productId: item.product.id,
            quantity: item.quantity,
            price: centsToString(item.priceCents),
            subtotal: centsToString(item.subtotalCents),
          })
          details.push({ ...detail, productName: item.product.name })
        }

        for (const update of inventoryUpdates) {
          await tx.orm.public.InventoryItem
            .where({ id: update.item.id })
            .update({ stock: decimalToString(update.stockAfter) })

          let movementStock = parseDecimal(update.item.stock)
          if (update.batchAllocations.length > 0) {
            for (const allocation of update.batchAllocations) {
              const stockAfter = subtractDecimals(movementStock, allocation.consumed)
              await tx.orm.public.InventoryBatch
                .where({ id: allocation.batch.id })
                .update({
                  quantityRemaining: decimalToString(allocation.quantityRemaining),
                })
              await tx.orm.public.StockMovement.create({
                inventoryItemId: update.item.id,
                inventoryBatchId: allocation.batch.id,
                userId,
                transactionId: transaction.id,
                type: 'SALE',
                quantity: decimalToString({
                  units: -allocation.consumed.units,
                  scale: allocation.consumed.scale,
                }),
                stockBefore: decimalToString(movementStock),
                stockAfter: decimalToString(stockAfter),
              })
              movementStock = stockAfter
            }
          }

          if (update.untrackedAllocation.units > 0n) {
            const stockAfter = subtractDecimals(
              movementStock,
              update.untrackedAllocation,
            )
            await tx.orm.public.StockMovement.create({
              inventoryItemId: update.item.id,
              userId,
              transactionId: transaction.id,
              type: 'SALE',
              quantity: decimalToString({
                units: -update.untrackedAllocation.units,
                scale: update.untrackedAllocation.scale,
              }),
              stockBefore: decimalToString(movementStock),
              stockAfter: decimalToString(stockAfter),
            })
            movementStock = stockAfter
          }

          if (update.batchAllocations.length === 0 && update.untrackedAllocation.units === 0n) {
            await tx.orm.public.StockMovement.create({
              inventoryItemId: update.item.id,
              userId,
              transactionId: transaction.id,
              type: 'SALE',
              quantity: decimalToString({
                units: -update.required.units,
                scale: update.required.scale,
              }),
              stockBefore: decimalToString(parseDecimal(update.item.stock)),
              stockAfter: decimalToString(update.stockAfter),
            })
          }
        }

        return { ...transaction, details }
      })
    },

    async createTransactionRecap({ transactionId, userId, ...recap }) {
      const db = await getDb()

      return db.transaction(async (tx) => {
        const transaction = await tx.orm.public.Transaction
          .where({ id: transactionId, userId })
          .forNoKeyUpdate()
          .first()

        if (!transaction) {
          throw new AppError('Transaction not found', 404)
        }

        const existingRecap = await tx.orm.public.DailyTransactionRecap
          .where({ transactionId })
          .first()
        if (existingRecap) {
          throw new AppError('A recap already exists for this transaction', 409)
        }

        return tx.orm.public.DailyTransactionRecap.create({
          transactionId,
          userId,
          actualMoneyInCash: centsToString(toMoneyCents(recap.actualMoneyInCash)),
          actualMoneyInCashless: centsToString(
            toMoneyCents(recap.actualMoneyInCashless),
          ),
          totalSales: centsToString(toMoneyCents(recap.totalSales)),
          recordedCashPayment: centsToString(
            toMoneyCents(recap.recordedCashPayment),
          ),
          recordedCashlessPayment: centsToString(
            toMoneyCents(recap.recordedCashlessPayment),
          ),
          totalCincauSold: decimalToString(parseDecimal(recap.totalCincauSold)),
          note: recap.note ?? null,
        })
      })
    },

    async listTransactions({
      actorRole,
      actorUserId,
      userId,
      paymentMethod,
      startDate,
      endDate,
      limit = 50,
    } = {}) {
      const db = await getDb()
      let query = db.orm.public.Transaction
      const targetUserId = actorRole === 'admin' ? userId : actorUserId
      if (targetUserId !== undefined) {
        query = query.where({ userId: targetUserId })
      }
      if (paymentMethod !== undefined) {
        query = query.where({ paymentMethod })
      }

      const rows = await query
        .orderBy((transaction) => transaction.createdAt.desc())
        .all()

      const filtered = rows
        .filter((tx) => isWithinDateRange(tx.createdAt, startDate, endDate))
        .slice(0, limit)

      return Promise.all(
        filtered.map(async (tx) => {
          const details = await db.orm.public.TransactionDetail
            .where({ transactionId: tx.id })
            .all()
          const recap = await db.orm.public.DailyTransactionRecap
            .where({ transactionId: tx.id })
            .first()
          return { ...tx, details, recap: recap || null }
        }),
      )
    },

    async listTransactionRecaps({
      actorRole,
      actorUserId,
      userId,
      startDate,
      endDate,
      limit = 50,
    } = {}) {
      const db = await getDb()
      let query = db.orm.public.DailyTransactionRecap
      const targetUserId = actorRole === 'admin' ? userId : actorUserId
      if (targetUserId !== undefined) {
        query = query.where({ userId: targetUserId })
      }

      const rows = await query
        .orderBy((recap) => recap.createdAt.desc())
        .all()

      const filtered = rows
        .filter((recap) => isWithinDateRange(recap.createdAt, startDate, endDate))
        .slice(0, limit)

      let totalActualCashCents = 0n
      let totalActualCashlessCents = 0n
      let totalSalesCents = 0n
      let totalRecordedCashCents = 0n
      let totalRecordedCashlessCents = 0n
      let totalCincauSold = { units: 0n, scale: 0 }

      const recaps = await Promise.all(
        filtered.map(async (recap) => {
          totalActualCashCents += toMoneyCents(recap.actualMoneyInCash)
          totalActualCashlessCents += toMoneyCents(recap.actualMoneyInCashless)
          totalSalesCents += toMoneyCents(recap.totalSales)
          totalRecordedCashCents += toMoneyCents(recap.recordedCashPayment)
          totalRecordedCashlessCents += toMoneyCents(recap.recordedCashlessPayment)
          totalCincauSold = addDecimals(
            totalCincauSold,
            parseDecimal(recap.totalCincauSold),
          )

          const transaction = await db.orm.public.Transaction
            .where({ id: recap.transactionId })
            .first()
          return { ...recap, transaction: transaction || null }
        }),
      )

      return {
        recaps,
        summary: {
          count: recaps.length,
          totalActualCash: centsToString(totalActualCashCents),
          totalActualCashless: centsToString(totalActualCashlessCents),
          totalSales: centsToString(totalSalesCents),
          totalRecordedCash: centsToString(totalRecordedCashCents),
          totalRecordedCashless: centsToString(totalRecordedCashlessCents),
          totalCincauSold: decimalToString(totalCincauSold),
        },
      }
    },

    async getTransactionRecap({ transactionId, actorRole, actorUserId }) {
      const db = await getDb()
      const recap = await db.orm.public.DailyTransactionRecap
        .where({ transactionId })
        .first()

      if (!recap || (actorRole !== 'admin' && recap.userId !== actorUserId)) {
        throw new AppError('Transaction recap not found', 404)
      }

      const transaction = await db.orm.public.Transaction
        .where({ id: transactionId })
        .first()

      return { ...recap, transaction: transaction || null }
    },
  }
}

export { createTransactionService }
