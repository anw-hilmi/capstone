import AppError from "../exceptions/AppError.js";
import {
  addDecimals,
  alignDecimals,
  decimalToString,
  parseDecimal,
  subtractDecimals,
} from "../utils/decimal.js";

function sumDecimals(values) {
  return values.reduce(
    (total, value) => addDecimals(total, parseDecimal(value)),
    { units: 0n, scale: 0 },
  );
}

function compareDecimals(left, right) {
  const aligned = alignDecimals(left, right);
  if (aligned.left === aligned.right) return 0;
  return aligned.left < aligned.right ? -1 : 1;
}

const WASTE_RETENTION_DAYS = 30;
const WASTE_RETENTION_MS = WASTE_RETENTION_DAYS * 24 * 60 * 60 * 1000;

function isWasteExpired(movement, now = Date.now()) {
  if (movement.purgedAt) return true;
  return now - new Date(movement.createdAt).getTime() > WASTE_RETENTION_MS;
}

function buildExpirationDate(receivedAt, shelfLifeDays) {
  if (shelfLifeDays === null || shelfLifeDays === undefined) return null;
  return new Date(receivedAt.getTime() + shelfLifeDays * 24 * 60 * 60 * 1000);
}

function createInventoryService({ getDb }) {
  async function getProductRecipes(db, productId) {
    const recipes = await db.orm.public.ProductRecipe.where({
      productId,
    }).all();

    return Promise.all(
      recipes.map(async (recipe) => {
        const inventoryItem = await db.orm.public.InventoryItem.where({
          id: recipe.inventoryItemId,
        }).first();
        return { ...recipe, inventoryItem };
      }),
    );
  }

  async function validateRecipes(tx, recipes) {
    for (const recipe of recipes) {
      const item = await tx.orm.public.InventoryItem.where({
        id: recipe.inventoryItemId,
      }).first();
      if (!item) {
        throw new AppError(
          `Inventory item ${recipe.inventoryItemId} was not found`,
          404,
        );
      }
    }
  }

  async function replaceRecipes(tx, productId, recipes) {
    await validateRecipes(tx, recipes);
    await tx.orm.public.ProductRecipe.where({ productId }).deleteAll();
    for (const recipe of recipes) {
      await tx.orm.public.ProductRecipe.create({
        productId,
        inventoryItemId: recipe.inventoryItemId,
        quantity: String(recipe.quantity),
      });
    }
  }

  return {
    async listProducts() {
      const db = await getDb();
      const products = await db.orm.public.Product.orderBy((product) =>
        product.name.asc(),
      ).all();

      return Promise.all(
        products.map(async (product) => ({
          ...product,
          recipes: await getProductRecipes(db, product.id),
        })),
      );
    },

    async createProduct({ name, size = null, price, recipes }) {
      const db = await getDb();
      return db.transaction(async (tx) => {
        const product = await tx.orm.public.Product.create({
          name,
          size: size ?? null,
          price: String(price),
        });
        await replaceRecipes(tx, product.id, recipes);
        return {
          ...product,
          recipes: await getProductRecipes(tx, product.id),
        };
      });
    },

    async updateProduct({ productId, ...changes }) {
      const db = await getDb();
      return db.transaction(async (tx) => {
        const product = await tx.orm.public.Product.where({ id: productId })
          .forNoKeyUpdate()
          .first();
        if (!product) throw new AppError("Product not found", 404);

        const { recipes, ...productChanges } = changes;
        const updatedProduct =
          Object.keys(productChanges).length > 0
            ? await tx.orm.public.Product.where({ id: productId }).update(
                productChanges.price === undefined
                  ? productChanges
                  : { ...productChanges, price: String(productChanges.price) },
              )
            : product;

        if (recipes) await replaceRecipes(tx, productId, recipes);

        return {
          ...updatedProduct,
          recipes: await getProductRecipes(tx, productId),
        };
      });
    },

    async listInventoryItems() {
      const db = await getDb();
      return db.orm.public.InventoryItem.orderBy((item) =>
        item.name.asc(),
      ).all();
    },

    async createInventoryItem({ name, unit, shelfLifeDays }) {
      const db = await getDb();
      return db.orm.public.InventoryItem.create({
        name,
        unit,
        shelfLifeDays: shelfLifeDays ?? null,
      });
    },

    async updateInventoryItem({ inventoryItemId, ...changes }) {
      const db = await getDb();
      const item = await db.orm.public.InventoryItem.where({
        id: inventoryItemId,
      }).first();
      if (!item) throw new AppError("Inventory item not found", 404);

      return db.orm.public.InventoryItem.where({ id: inventoryItemId }).update(
        changes,
      );
    },

    async restock({
      inventoryItemId,
      quantity,
      receivedAt: receivedAtValue,
      expiresAt: expiresAtValue,
      notes,
      userId,
    }) {
      const db = await getDb();
      const amount = parseDecimal(String(quantity));
      if (amount.units <= 0n) {
        throw new AppError("Restock quantity must be greater than zero", 400);
      }

      return db.transaction(async (tx) => {
        const item = await tx.orm.public.InventoryItem.where({
          id: inventoryItemId,
        })
          .forNoKeyUpdate()
          .first();
        if (!item) throw new AppError("Inventory item not found", 404);

        const receivedAt = receivedAtValue
          ? new Date(receivedAtValue)
          : new Date();
        const expiresAt =
          expiresAtValue === null
            ? null
            : expiresAtValue
              ? new Date(expiresAtValue)
              : buildExpirationDate(receivedAt, item.shelfLifeDays);
        if (expiresAt && expiresAt.getTime() < receivedAt.getTime()) {
          throw new AppError(
            "Expiration must not precede the received date",
            400,
          );
        }

        const stockBefore = parseDecimal(item.stock);
        const stockAfter = addDecimals(stockBefore, amount);
        const batch = await tx.orm.public.InventoryBatch.create({
          inventoryItemId,
          quantityReceived: decimalToString(amount),
          quantityRemaining: decimalToString(amount),
          receivedAt,
          expiresAt,
        });
        await tx.orm.public.InventoryItem.where({ id: inventoryItemId }).update(
          { stock: decimalToString(stockAfter) },
        );
        const movement = await tx.orm.public.StockMovement.create({
          inventoryItemId,
          inventoryBatchId: batch.id,
          userId,
          type: "RESTOCK",
          quantity: decimalToString(amount),
          stockBefore: decimalToString(stockBefore),
          stockAfter: decimalToString(stockAfter),
          notes: notes ?? null,
        });

        return { batch, movement };
      });
    },

    async listMovements({ inventoryItemId, type, limit }) {
      const db = await getDb();
      let movements = db.orm.public.StockMovement;
      if (inventoryItemId !== undefined) {
        movements = movements.where({ inventoryItemId });
      }
      if (type !== undefined) movements = movements.where({ type });

      const rows = await movements
        .orderBy((movement) => movement.createdAt.desc())
        .limit(limit)
        .all();
      return Promise.all(
        rows.map(async (movement) => ({
          ...movement,
          inventoryItem: await db.orm.public.InventoryItem.where({
            id: movement.inventoryItemId,
          }).first(),
        })),
      );
    },

    async editBatch({ inventoryBatchId, newBatch, userId }) {
      const db = await getDb();

      return db.transaction(async (tx) => {
        const batchRef = await tx.orm.public.InventoryBatch.where({
          id: inventoryBatchId,
        }).first();
        if (!batchRef) throw new AppError("No batch found", 404);

        const item = await tx.orm.public.InventoryItem.where({
          id: batchRef.inventoryItemId,
        })
          .forNoKeyUpdate()
          .first();
        const batch = await tx.orm.public.InventoryBatch.where({
          id: inventoryBatchId,
        })
          .forNoKeyUpdate()
          .first();
        if (!item || !batch) throw new AppError("No batch found", 404);

        const updateData = {};
        let delta = { units: 0n, scale: 0 };

        if (newBatch.quantityRemaining !== undefined) {
          const nextQty = parseDecimal(String(newBatch.quantityRemaining));
          if (nextQty.units < 0n) {
            throw new AppError("Remaining quantity cannot be negative", 400);
          }
          const prevQty = parseDecimal(batch.quantityRemaining);
          delta = subtractDecimals(nextQty, prevQty);
          updateData.quantityRemaining = decimalToString(nextQty);
        }

        if (newBatch.expiresAt !== undefined) {
          const expiresAt =
            newBatch.expiresAt === null ? null : new Date(newBatch.expiresAt);
          if (
            expiresAt &&
            expiresAt.getTime() < new Date(batch.receivedAt).getTime()
          ) {
            throw new AppError(
              "Expiration must not precede the received date",
              400,
            );
          }
          updateData.expiresAt = expiresAt;
        }

        const updatedBatch =
          Object.keys(updateData).length > 0
            ? await tx.orm.public.InventoryBatch.where({
                id: inventoryBatchId,
              }).update(updateData)
            : batch;

        let movement = null;

        if (delta.units !== 0n) {
          const stockBefore = parseDecimal(item.stock);
          const stockAfter = addDecimals(stockBefore, delta);
          if (stockAfter.units < 0n) {
            throw new AppError(
              "Adjustment would make total stock negative",
              409,
            );
          }

          await tx.orm.public.InventoryItem.where({ id: item.id }).update({
            stock: decimalToString(stockAfter),
          });

          movement = await tx.orm.public.StockMovement.create({
            inventoryItemId: item.id,
            inventoryBatchId: batch.id,
            userId,
            type: "ADJUSTMENT",
            quantity: decimalToString(delta),
            stockBefore: decimalToString(stockBefore),
            stockAfter: decimalToString(stockAfter),
            notes: newBatch.notes ?? `Edited batch #${batch.id}`,
          });
        }

        return { batch: updatedBatch, movement };
      });
    },

    async getExpiryReport() {
      const db = await getDb();
      return db.transaction(
        async (tx) => {
          const now = Date.now();
          const items = await tx.orm.public.InventoryItem.orderBy((item) =>
            item.name.asc(),
          ).all();
          const report = await Promise.all(
            items.map(async (item) => {
              const batches = await tx.orm.public.InventoryBatch.where({
                inventoryItemId: item.id,
              }).all();
              const remainingBatches = batches.filter(
                (batch) =>
                  compareDecimals(parseDecimal(batch.quantityRemaining), {
                    units: 0n,
                    scale: 0,
                  }) > 0,
              );
              const expired = remainingBatches.filter(
                (batch) =>
                  batch.expiresAt !== null &&
                  new Date(batch.expiresAt).getTime() <= now,
              );
              const usable = remainingBatches.filter(
                (batch) =>
                  batch.expiresAt === null ||
                  new Date(batch.expiresAt).getTime() > now,
              );
              const batchStock = sumDecimals(
                remainingBatches.map((batch) => batch.quantityRemaining),
              );
              const untrackedDifference = subtractDecimals(
                parseDecimal(item.stock),
                batchStock,
              );
              if (untrackedDifference.units < 0n) {
                throw new AppError(
                  `Batch balances exceed aggregate stock for ${item.name}; reconcile inventory`,
                  409,
                );
              }
              const unknownExpiryStock =
                untrackedDifference.units > 0n
                  ? untrackedDifference
                  : { units: 0n, scale: 0 };
              const usableStock = sumDecimals(
                usable.map((batch) => batch.quantityRemaining),
              );

              return {
                inventoryItemId: item.id,
                name: item.name,
                unit: item.unit,
                expiredStock: decimalToString(
                  sumDecimals(expired.map((batch) => batch.quantityRemaining)),
                ),
                usableStock: decimalToString(usableStock),
                unknownExpiryStock: decimalToString(unknownExpiryStock),
                notExpiredStock: decimalToString(usableStock),
                batches: remainingBatches.map((batch) => ({
                  ...batch,
                  status:
                    batch.expiresAt === null
                      ? "NO_EXPIRY"
                      : new Date(batch.expiresAt).getTime() <= now
                        ? "EXPIRED"
                        : "USABLE",
                })),
              };
            }),
          );

          return {
            asOf: new Date(now).toISOString(),
            items: report,
            totals: {
              expiredStock: decimalToString(
                sumDecimals(report.map((item) => item.expiredStock)),
              ),
              usableStock: decimalToString(
                sumDecimals(report.map((item) => item.usableStock)),
              ),
              unknownExpiryStock: decimalToString(
                sumDecimals(report.map((item) => item.unknownExpiryStock)),
              ),
              notExpiredStock: decimalToString(
                sumDecimals(report.map((item) => item.notExpiredStock)),
              ),
            },
          };
        },
        { isolationLevel: "RepeatableRead" },
      );
    },

    async discardBatch({ batchId, quantity, notes, userId }) {
      const db = await getDb();
      const amount = parseDecimal(String(quantity));
      if (amount.units <= 0n) {
        throw new AppError("Discard quantity must be greater than zero", 400);
      }

      return db.transaction(async (tx) => {
        const batchReference = await tx.orm.public.InventoryBatch.where({
          id: batchId,
        }).first();
        if (!batchReference)
          throw new AppError("Inventory batch not found", 404);

        const item = await tx.orm.public.InventoryItem.where({
          id: batchReference.inventoryItemId,
        })
          .forNoKeyUpdate()
          .first();
        const batch = await tx.orm.public.InventoryBatch.where({ id: batchId })
          .forNoKeyUpdate()
          .first();
        if (!item || !batch)
          throw new AppError("Inventory batch not found", 404);
        const remaining = parseDecimal(batch.quantityRemaining);
        if (compareDecimals(amount, remaining) > 0) {
          throw new AppError(
            "Discard quantity exceeds the batch quantity",
            409,
          );
        }

        const stockBefore = parseDecimal(item.stock);
        if (compareDecimals(amount, stockBefore) > 0) {
          throw new AppError(
            "Discard quantity exceeds total inventory stock",
            409,
          );
        }
        const stockAfter = subtractDecimals(stockBefore, amount);
        const quantityRemaining = subtractDecimals(remaining, amount);
        await tx.orm.public.InventoryBatch.where({ id: batchId }).update({
          quantityRemaining: decimalToString(quantityRemaining),
        });
        await tx.orm.public.InventoryItem.where({ id: item.id }).update({
          stock: decimalToString(stockAfter),
        });
        return tx.orm.public.StockMovement.create({
          inventoryItemId: item.id,
          inventoryBatchId: batchId,
          userId,
          type: "WASTE",
          quantity: decimalToString({
            units: -amount.units,
            scale: amount.scale,
          }),
          stockBefore: decimalToString(stockBefore),
          stockAfter: decimalToString(stockAfter),
          notes: notes ?? null,
        });
      });
    },

    async listWaste({
      inventoryItemId,
      includeRestored = false,
      limit = 50,
    } = {}) {
      const db = await getDb();
      const now = Date.now();
      let query = db.orm.public.StockMovement.where({ type: "WASTE" });
      if (inventoryItemId !== undefined) {
        query = query.where({ inventoryItemId });
      }

      const rows = await query
        .orderBy((movement) => movement.createdAt.desc())
        .all();

      const visible = rows
        .filter((movement) => !isWasteExpired(movement, now))
        .filter((movement) => includeRestored || !movement.restoredAt)
        .slice(0, limit);

      return Promise.all(
        visible.map(async (movement) => ({
          ...movement,
          canRestore: !movement.restoredAt,
          expiresAt: new Date(
            new Date(movement.createdAt).getTime() + WASTE_RETENTION_MS,
          ).toISOString(),
          inventoryItem: await db.orm.public.InventoryItem.where({
            id: movement.inventoryItemId,
          }).first(),
        })),
      );
    },

    async restoreWaste({ movementId, notes, userId }) {
      const db = await getDb();

      return db.transaction(async (tx) => {
        const movement = await tx.orm.public.StockMovement.where({
          id: movementId,
          type: "WASTE",
        })
          .forNoKeyUpdate()
          .first();

        if (!movement) {
          throw new AppError("Waste movement not found", 404);
        }
        if (movement.restoredAt) {
          throw new AppError("Waste movement has already been restored", 409);
        }
        if (isWasteExpired(movement)) {
          throw new AppError(
            "Waste record has expired past the 30-day retention period and cannot be restored",
            409,
          );
        }

        const item = await tx.orm.public.InventoryItem.where({
          id: movement.inventoryItemId,
        })
          .forNoKeyUpdate()
          .first();
        if (!item) {
          throw new AppError("Inventory item not found", 404);
        }

        const parsedQuantity = parseDecimal(movement.quantity);
        const restoredAmount = {
          units:
            parsedQuantity.units < 0n
              ? -parsedQuantity.units
              : parsedQuantity.units,
          scale: parsedQuantity.scale,
        };

        if (
          movement.inventoryBatchId !== null &&
          movement.inventoryBatchId !== undefined
        ) {
          const batch = await tx.orm.public.InventoryBatch.where({
            id: movement.inventoryBatchId,
          })
            .forNoKeyUpdate()
            .first();
          if (batch) {
            const batchAfter = addDecimals(
              parseDecimal(batch.quantityRemaining),
              restoredAmount,
            );
            await tx.orm.public.InventoryBatch.where({ id: batch.id }).update({
              quantityRemaining: decimalToString(batchAfter),
            });
          }
        }

        const stockBefore = parseDecimal(item.stock);
        const stockAfter = addDecimals(stockBefore, restoredAmount);
        await tx.orm.public.InventoryItem.where({ id: item.id }).update({
          stock: decimalToString(stockAfter),
        });

        const restoredAt = new Date();
        await tx.orm.public.StockMovement.where({ id: movementId }).update({
          restoredAt,
        });

        const adjustmentMovement = await tx.orm.public.StockMovement.create({
          inventoryItemId: item.id,
          inventoryBatchId: movement.inventoryBatchId ?? null,
          userId,
          type: "ADJUSTMENT",
          quantity: decimalToString(restoredAmount),
          stockBefore: decimalToString(stockBefore),
          stockAfter: decimalToString(stockAfter),
          notes: notes ?? `Restored from waste movement #${movementId}`,
        });

        const restoredMovement = await tx.orm.public.StockMovement.where({
          id: movementId,
        }).first();

        return { restoredMovement, adjustmentMovement };
      });
    },

    async purgeExpiredWaste() {
      const db = await getDb();
      const now = Date.now();

      return db.transaction(async (tx) => {
        const rows = await tx.orm.public.StockMovement.where({ type: "WASTE" })
          .forNoKeyUpdate()
          .all();

        const toPurge = rows.filter(
          (movement) =>
            !movement.purgedAt &&
            now - new Date(movement.createdAt).getTime() > WASTE_RETENTION_MS,
        );

        const purgedAt = new Date();
        for (const movement of toPurge) {
          await tx.orm.public.StockMovement.where({ id: movement.id }).update({
            purgedAt,
          });
        }

        return { purgedCount: toPurge.length };
      });
    },
  };
}

export { createInventoryService };
