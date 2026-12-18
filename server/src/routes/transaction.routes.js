import express from "express";
import authenticate from "../middlewares/authenticate.js";
import authorize, { ROLES } from "../middlewares/authorize.js";
import validate from "../middlewares/validate.js";
import { createTransactionController } from "../controllers/transaction.controller.js";
import { createTransactionService } from "../services/transaction.service.js";
import { createAuthService } from "../services/auth.service.js";
import {
  createTransactionSchema,
  transactionIdParamsSchema,
  createTransactionRecapSchema,
  listTransactionsQuerySchema,
  listRecapsQuerySchema,
} from "../validations/transaction.validation.js";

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

function createTransactionRouter(options = {}) {
  const getDb = options.getDb || getPrismaDb;
  const authService = createAuthService({
    getDb,
    getAccessSecret: options.getAccessSecret || (() => process.env.JWT_SECRET),
    getRefreshSecret:
      options.getRefreshSecret || (() => process.env.JWT_REFRESH_SECRET),
  });
  const authenticateToken =
    options.authenticateAccessToken || authService.authenticateAccessToken;
  const transactionService = createTransactionService({ getDb });
  const controller = createTransactionController(transactionService);
  const router = express.Router();

  /**
   * @openapi
   * /api/transactions:
   *   post:
   *     summary: Membuat transaksi penjualan
   *     tags: [Transaksi]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/CreateTransactionRequestDTO'
   *     responses:
   *       201:
   *         description: Transaksi beserta detail dan mutasi stok berhasil dibuat.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/CreateTransactionResponseDTO'
   *       400:
   *         description: Data transaksi atau pembayaran tidak valid.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ValidationErrorResponse'
   *       401:
   *         description: Access token tidak valid atau tidak ada.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       403:
   *         description: Hanya pegawai yang dapat membuat transaksi.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       404:
   *         description: Produk tidak ditemukan atau tidak aktif.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       409:
   *         description: Stok tidak mencukupi.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post(
    "/",
    authenticate(authenticateToken),
    authorize([ROLES.USER]),
    validate(createTransactionSchema),
    controller.createTransaction,
  );

  /**
   * @openapi
   * /api/transactions:
   *   get:
   *     summary: Melihat daftar transaksi penjualan
   *     tags: [Transaksi]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: userId
   *         schema: { type: integer, minimum: 1 }
   *       - in: query
   *         name: paymentMethod
   *         schema: { type: string, enum: [CASH, CASHLESS] }
   *       - in: query
   *         name: startDate
   *         schema: { type: string, format: date }
   *       - in: query
   *         name: endDate
   *         schema: { type: string, format: date }
   *       - in: query
   *         name: limit
   *         schema: { type: integer, minimum: 1, maximum: 200, default: 50 }
   *     responses:
   *       200:
   *         description: Daftar transaksi beserta detail dan rekapnya.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/TransactionListResponseDTO'
   */
  router.get(
    "/",
    authenticate(authenticateToken),
    authorize([ROLES.USER, ROLES.ADMIN]),
    validate(listTransactionsQuerySchema, "query"),
    controller.listTransactions,
  );

  /**
   * @openapi
   * /api/transactions/recaps:
   *   get:
   *     summary: Melihat hasil rekap transaksi penjualan beserta ringkasannya
   *     tags: [Transaksi]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: query
   *         name: userId
   *         schema: { type: integer, minimum: 1 }
   *       - in: query
   *         name: startDate
   *         schema: { type: string, format: date }
   *       - in: query
   *         name: endDate
   *         schema: { type: string, format: date }
   *       - in: query
   *         name: limit
   *         schema: { type: integer, minimum: 1, maximum: 200, default: 50 }
   *     responses:
   *       200:
   *         description: Daftar rekap transaksi dan total ringkasan penjualan.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/TransactionRecapListResponseDTO'
   */
  router.get(
    "/recaps",
    authenticate(authenticateToken),
    authorize([ROLES.USER, ROLES.ADMIN]),
    validate(listRecapsQuerySchema, "query"),
    controller.listTransactionRecaps,
  );

  /**
   * @openapi
   * /api/transactions/{transactionId}/recap:
   *   get:
   *     summary: Melihat detail rekap untuk satu transaksi
   *     tags: [Transaksi]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: transactionId
   *         required: true
   *         schema: { type: integer, minimum: 1 }
   *     responses:
   *       200:
   *         description: Detail rekap transaksi.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/CreateTransactionRecapResponseDTO'
   *       404:
   *         description: Rekap transaksi tidak ditemukan.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.get(
    "/:transactionId/recap",
    authenticate(authenticateToken),
    authorize([ROLES.USER, ROLES.ADMIN]),
    validate(transactionIdParamsSchema, "params"),
    controller.getTransactionRecap,
  );

  /**
   * @openapi
   * /api/transactions/{transactionId}/recap:
   *   post:
   *     summary: Mencatat rekap aktual untuk transaksi
   *     tags: [Transaksi]
   *     security:
   *       - bearerAuth: []
   *     parameters:
   *       - in: path
   *         name: transactionId
   *         required: true
   *         schema: { type: integer, minimum: 1 }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/CreateTransactionRecapRequestDTO'
   *     responses:
   *       201:
   *         description: Rekap transaksi berhasil dibuat.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/CreateTransactionRecapResponseDTO'
   *       400:
   *         description: Data rekap tidak valid.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ValidationErrorResponse'
   *       401:
   *         description: Access token tidak valid atau tidak ada.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       403:
   *         description: Hanya pegawai yang dapat membuat rekap.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       404:
   *         description: Transaksi tidak ditemukan.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       409:
   *         description: Rekap untuk transaksi ini sudah ada.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post(
    "/:transactionId/recap",
    authenticate(authenticateToken),
    authorize([ROLES.USER]),
    validate(transactionIdParamsSchema, "params"),
    validate(createTransactionRecapSchema),
    controller.createTransactionRecap,
  );

  return router;
}

export default createTransactionRouter;
