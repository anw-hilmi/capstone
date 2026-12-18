import express from "express";
import authenticate from "../middlewares/authenticate.js";
import authorize, { ROLES } from "../middlewares/authorize.js";
import validate from "../middlewares/validate.js";
import { createUserController } from "../controllers/user.controller.js";
import { createUserService } from "../services/user.service.js";
import { createAuthService } from "../services/auth.service.js";
import {
  userIdParamsSchema,
  listUsersQuerySchema,
  createUserSchema,
  updateUserSchema,
} from "../validations/user.validation.js";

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

function createUserRouter(options = {}) {
  const getDb = options.getDb || getPrismaDb;
  const authService = createAuthService({
    getDb,
    getAccessSecret: options.getAccessSecret || (() => process.env.JWT_SECRET),
    getRefreshSecret:
      options.getRefreshSecret || (() => process.env.JWT_REFRESH_SECRET),
  });
  const authenticateToken =
    options.authenticateAccessToken || authService.authenticateAccessToken;
  const controller = createUserController(createUserService({ getDb }));
  const router = express.Router();
  const protect = [authenticate(authenticateToken), authorize([ROLES.ADMIN])];

  /**
   * @openapi
   * /api/users:
   *   get:
   *     summary: Melihat daftar akun pengguna
   *     tags: [Pengguna]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - in: query
   *         name: role
   *         schema: { type: string, enum: [admin, employee] }
   *       - in: query
   *         name: isActive
   *         schema: { type: boolean }
   *     responses:
   *       200:
   *         description: Daftar akun pengguna
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/AdminUserListResponseDTO'
   *       403: { description: Hanya admin yang dapat mengelola akun }
   */
  router.get(
    "/",
    ...protect,
    validate(listUsersQuerySchema, "query"),
    controller.listUsers,
  );

  /**
   * @openapi
   * /api/users:
   *   post:
   *     summary: Menambah akun karyawan atau admin baru
   *     tags: [Pengguna]
   *     security: [{ bearerAuth: [] }]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/CreateAdminUserRequestDTO'
   *     responses:
   *       201:
   *         description: Akun berhasil dibuat
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/AdminUserResponseDTO'
   *       400: { description: Data akun tidak valid }
   *       403: { description: Hanya admin yang dapat menambah akun }
   *       409: { description: Email sudah terdaftar }
   */
  router.post(
    "/",
    ...protect,
    validate(createUserSchema),
    controller.createUser,
  );

  /**
   * @openapi
   * /api/users/{userId}:
   *   patch:
   *     summary: Mengubah data atau peran akun pengguna
   *     tags: [Pengguna]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - in: path
   *         name: userId
   *         required: true
   *         schema: { type: integer, minimum: 1 }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/UpdateAdminUserRequestDTO'
   *     responses:
   *       200:
   *         description: Akun berhasil diperbarui
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/AdminUserResponseDTO'
   *       400: { description: Data pembaruan tidak valid }
   *       403: { description: Hanya admin yang dapat mengubah akun }
   *       404: { description: Akun tidak ditemukan }
   *       409: { description: Email sudah digunakan akun lain }
   */
  router.patch(
    "/:userId",
    ...protect,
    validate(userIdParamsSchema, "params"),
    validate(updateUserSchema),
    controller.updateUser,
  );

  /**
   * @openapi
   * /api/users/{userId}:
   *   delete:
   *     summary: Menghapus (menonaktifkan) akun pengguna
   *     tags: [Pengguna]
   *     security: [{ bearerAuth: [] }]
   *     parameters:
   *       - in: path
   *         name: userId
   *         required: true
   *         schema: { type: integer, minimum: 1 }
   *     responses:
   *       204:
   *         description: Akun dinonaktifkan dan seluruh sesi refresh dicabut
   *       403: { description: Hanya admin yang dapat menghapus akun }
   *       404: { description: Akun tidak ditemukan }
   *       409: { description: Tidak dapat menghapus akun sendiri }
   */
  router.delete(
    "/:userId",
    ...protect,
    validate(userIdParamsSchema, "params"),
    controller.deleteUser,
  );

  return router;
}

export default createUserRouter;
