import express from "express";
import authenticate from "../middlewares/authenticate.js";
import authorize, { ROLES } from "../middlewares/authorize.js";
import validate from "../middlewares/validate.js";
import { createInventoryController } from "../controllers/inventory.controller.js";
import { createInventoryService } from "../services/inventory.service.js";
import { createAuthService } from "../services/auth.service.js";
import {
  createInventoryItemSchema,
  createProductSchema,
  discardBatchSchema,
  editBatchSchema,
  idParams,
  listMovementsSchema,
  listWasteSchema,
  restockSchema,
  restoreWasteSchema,
  updateInventoryItemSchema,
  updateProductSchema,
} from "../validations/inventory.validation.js";

let prismaDbPromise;

function getPrismaDb() {
  if (!prismaDbPromise) {
    prismaDbPromise = import("../prisma/db.js")
      .then(({ db }) => db)
      .catch((error) => {
        prismaDbPromise = undefined;
        throw error;
      });
  }

  return prismaDbPromise;
}

function createInventoryRouter(options = {}) {
  const getDb = options.getDb || getPrismaDb;
  const authService = createAuthService({
    getDb,
    getAccessSecret: options.getAccessSecret || (() => process.env.JWT_SECRET),
    getRefreshSecret:
      options.getRefreshSecret || (() => process.env.JWT_REFRESH_SECRET),
  });
  const authenticateToken =
    options.authenticateAccessToken || authService.authenticateAccessToken;
  const controller = createInventoryController(
    createInventoryService({ getDb }),
  );
  const router = express.Router();
  const protect = [authenticate(authenticateToken), authorize([ROLES.ADMIN])];
  const protectRead = [
    authenticate(authenticateToken),
    authorize([ROLES.ADMIN, ROLES.EMPLOYEE]), // ganti ROLES.USER jika nama di authorize.js berbeda
  ];
  /**
   * @openapi
   * /api/inventory/products:
   *   get:
   *     summary: Melihat produk dan resep
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     responses:
   *       200:
   *         description: Daftar produk beserta bahan resep
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ProductListResponseDTO'
   *       403: { description: Hanya admin dan karyawan yang dapat mengakses daftar produk }
   */
  router.get("/products", ...protectRead, controller.listProducts);
  /**
   * @openapi
   * /api/inventory/products:
   *   post:
   *     summary: Membuat produk beserta resepnya
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/CreateProductRequestDTO'
   *     responses:
   *       201:
   *         description: Produk berhasil dibuat
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ProductResponseDTO'
   *       400: { description: Data produk atau resep tidak valid }
   *       404: { description: Bahan resep tidak ditemukan }
   */
  router.post(
    "/products",
    ...protect,
    validate(createProductSchema),
    controller.createProduct,
  );
  /**
   * @openapi
   * /api/inventory/products/{productId}:
   *   patch:
   *     summary: Mengubah produk atau mengganti resepnya
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - in: path
   *         name: productId
   *         required: true
   *         schema: { type: integer, minimum: 1 }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/UpdateProductRequestDTO'
   *     responses:
   *       200:
   *         description: Produk berhasil diperbarui
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ProductResponseDTO'
   *       404: { description: Produk tidak ditemukan }
   */
  router.patch(
    "/products/:productId",
    ...protect,
    validate(idParams("productId"), "params"),
    validate(updateProductSchema),
    controller.updateProduct,
  );

  /**
   * @openapi
   * /api/inventory/items:
   *   get:
   *     summary: Melihat bahan inventaris
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     responses:
   *       200:
   *         description: Daftar bahan dan saldo stok
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/InventoryItemListResponseDTO'
   */
  router.get("/items", ...protectRead, controller.listInventoryItems);
  /**
   * @openapi
   * /api/inventory/items:
   *   post:
   *     summary: Membuat bahan inventaris
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/CreateInventoryItemRequestDTO'
   *     responses:
   *       201:
   *         description: Bahan berhasil dibuat dengan stok awal nol
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/InventoryItemResponseDTO'
   */
  router.post(
    "/items",
    ...protect,
    validate(createInventoryItemSchema),
    controller.createInventoryItem,
  );
  /**
   * @openapi
   * /api/inventory/items/{inventoryItemId}:
   *   patch:
   *     summary: Mengubah data bahan atau umur simpannya
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - in: path
   *         name: inventoryItemId
   *         required: true
   *         schema: { type: integer, minimum: 1 }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/UpdateInventoryItemRequestDTO'
   *     responses:
   *       200:
   *         description: Bahan berhasil diperbarui
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/InventoryItemResponseDTO'
   *       404: { description: Bahan tidak ditemukan }
   */
  router.patch(
    "/items/:inventoryItemId",
    ...protect,
    validate(idParams("inventoryItemId"), "params"),
    validate(updateInventoryItemSchema),
    controller.updateInventoryItem,
  );
  /**
   * @openapi
   * /api/inventory/items/{inventoryItemId}/restocks:
   *   post:
   *     summary: Mencatat penerimaan stok sebagai batch baru
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - in: path
   *         name: inventoryItemId
   *         required: true
   *         schema: { type: integer, minimum: 1 }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/CreateRestockRequestDTO'
   *     responses:
   *       201:
   *         description: Batch dan mutasi restock berhasil dicatat
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/RestockResponseDTO'
   *       400: { description: Tanggal kedaluwarsa mendahului tanggal penerimaan }
   *       404: { description: Bahan tidak ditemukan }
   */
  router.post(
    "/items/:inventoryItemId/restocks",
    ...protect,
    validate(idParams("inventoryItemId"), "params"),
    validate(restockSchema),
    controller.restock,
  );

  /**
   * @openapi
   * /api/inventory/expiry:
   *   get:
   *     summary: Melihat stok kedaluwarsa, layak pakai, dan tanpa tanggal kedaluwarsa
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     responses:
   *       200:
   *         description: Ringkasan stok berdasarkan tanggal kedaluwarsa batch
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/InventoryExpiryReportDTO'
   *       409:
   *         description: Saldo batch melebihi saldo agregat dan perlu direkonsiliasi
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.get("/expiry", ...protectRead, controller.getExpiryReport);
  /**
   * @openapi
   * /api/inventory/movements:
   *   get:
   *     summary: Melihat riwayat pergerakan stok
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - in: query
   *         name: inventoryItemId
   *         schema: { type: integer, minimum: 1 }
   *       - in: query
   *         name: type
   *         schema: { type: string, enum: [RESTOCK, SALE, ADJUSTMENT, WASTE] }
   *       - in: query
   *         name: limit
   *         schema: { type: integer, minimum: 1, maximum: 200, default: 50 }
   *     responses:
   *       200:
   *         description: Riwayat mutasi terbaru
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/StockMovementListResponseDTO'
   */
  router.get(
    "/movements",
    ...protect,
    validate(listMovementsSchema, "query"),
    controller.listMovements,
  );

  /**
   * @openapi
   * /api/inventory/batches/{id}:
   *   patch:
   *     summary: Mengedit stok per batch yang telah dimasukkan
   *     tags: [Inventaris]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema: { type: integer, minimum: 1 }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/EditBatchRequestDTO'
   *     responses:
   *       200:
   *         description: Stok batch berhasil diubah
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/EditBatchResponseDTO'
   *       404: { description: Batch tidak ditemukan }
   *       409: { description: Jumlah melebihi stok batch }
   *       422: { description: Validasi input gagal }
   */
  router.patch(
    "/batches/:id",
    ...protect,
    validate(idParams("id"), "params"),
    validate(editBatchSchema),
    controller.editBatch,
  );

  /**
   * @openapi
   * /api/inventory/batches/{batchId}/waste:
   *   post:
   *     summary: Membuang stok dari batch dan mencatat mutasi waste
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - in: path
   *         name: batchId
   *         required: true
   *         schema: { type: integer, minimum: 1 }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/DiscardStockBatchRequestDTO'
   *     responses:
   *       201:
   *         description: Pengurangan stok dan mutasi waste berhasil dicatat
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/StockMovementResponseDTO'
   *       404: { description: Batch tidak ditemukan }
   *       409: { description: Jumlah melebihi stok batch }
   */
  router.post(
    "/batches/:batchId/waste",
    ...protect,
    validate(idParams("batchId"), "params"),
    validate(discardBatchSchema),
    controller.discardBatch,
  );

  /**
   * @openapi
   * /api/inventory/waste:
   *   get:
   *     summary: Melihat daftar stok dibuang yang masih dalam masa retensi 30 hari
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - in: query
   *         name: inventoryItemId
   *         schema: { type: integer, minimum: 1 }
   *       - in: query
   *         name: includeRestored
   *         schema: { type: boolean, default: false }
   *       - in: query
   *         name: limit
   *         schema: { type: integer, minimum: 1, maximum: 200, default: 50 }
   *     responses:
   *       200:
   *         description: Daftar catatan pembuangan stok yang dapat dipulihkan
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/WasteListResponseDTO'
   */
  router.get(
    "/waste",
    ...protect,
    validate(listWasteSchema, "query"),
    controller.listWaste,
  );

  /**
   * @openapi
   * /api/inventory/waste/{movementId}/restore:
   *   post:
   *     summary: Memulihkan stok yang sebelumnya dibuang ke saldo inventaris
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - in: path
   *         name: movementId
   *         required: true
   *         schema: { type: integer, minimum: 1 }
   *     requestBody:
   *       required: false
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/RestoreWasteRequestDTO'
   *     responses:
   *       200:
   *         description: Stok berhasil dipulihkan dan mutasi penyesuaian dicatat
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/RestoreWasteResponseDTO'
   *       404: { description: Catatan pembuangan stok tidak ditemukan }
   *       409: { description: Catatan sudah dipulihkan atau melewati batas 30 hari }
   */
  router.post(
    "/waste/:movementId/restore",
    ...protect,
    validate(idParams("movementId"), "params"),
    validate(restoreWasteSchema),
    controller.restoreWaste,
  );

  /**
   * @openapi
   * /api/inventory/waste/expired:
   *   delete:
   *     summary: Menghapus permanen (purge) catatan pembuangan yang lebih dari 30 hari
   *     tags: [Inventaris]
   *     security: [{ bearerAuth: [] }]
   *     responses:
   *       200:
   *         description: Jumlah catatan kedaluwarsa yang dibersihkan
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/PurgeWasteResponseDTO'
   */
  router.delete("/waste/expired", ...protect, controller.purgeExpiredWaste);

  return router;
}

export default createInventoryRouter;
