import express from "express";
import authenticate from "../middlewares/authenticate.js";
import authorize, { ROLES } from "../middlewares/authorize.js";
import validate from "../middlewares/validate.js";
import { createAuthController } from "../controllers/auth.controller.js";
import { createAuthService } from "../services/auth.service.js";
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  changeUserPasswordSchema,
  updateProfileSchema,
} from "../validations/auth.validation.js";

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

function createAuthRouter(options = {}) {
  const authService = createAuthService({
    getDb: options.getDb || getPrismaDb,
    getAccessSecret: options.getAccessSecret || (() => process.env.JWT_SECRET),
    getRefreshSecret:
      options.getRefreshSecret || (() => process.env.JWT_REFRESH_SECRET),
  });
  const controller = createAuthController(authService);
  const router = express.Router();

  /**
   * @openapi
   * /api/auth/register:
   *   post:
   *     summary: Mendaftarkan akun pegawai
   *     tags: [Autentikasi]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/RegisterRequest'
   *     responses:
   *       201:
   *         description: Akun pegawai berhasil dibuat dan cookie refresh diterbitkan.
   *         headers:
   *           Set-Cookie:
   *             schema:
   *               type: string
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/AuthSession'
   *       400:
   *         description: Data pendaftaran tidak valid.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ValidationErrorResponse'
   *       409:
   *         description: Email sudah terdaftar.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post("/register", validate(registerSchema), controller.register);

  /**
   * @openapi
   * /api/auth/register-admin:
   *   post:
   *     summary: Mendaftarkan akun admin
   *     tags: [Autentikasi]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/RegisterRequest'
   *     responses:
   *       201:
   *         description: Akun admin berhasil dibuat dan cookie refresh diterbitkan.
   *         headers:
   *           Set-Cookie:
   *             schema:
   *               type: string
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/AuthSession'
   *       400:
   *         description: Data pendaftaran tidak valid.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ValidationErrorResponse'
   *       409:
   *         description: Email sudah terdaftar.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post(
    "/register-admin",
    validate(registerSchema),
    controller.registerAdmin,
  );

  /**
   * @openapi
   * /api/auth/login:
   *   post:
   *     summary: Masuk sebagai pegawai
   *     tags: [Autentikasi]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/LoginRequest'
   *     responses:
   *       200:
   *         description: Berhasil masuk; refresh token disimpan di cookie HttpOnly.
   *         headers:
   *           Set-Cookie:
   *             schema:
   *               type: string
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/AuthSession'
   *       400:
   *         description: Data masuk tidak valid.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ValidationErrorResponse'
   *       401:
   *         description: Email atau kata sandi salah.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post("/login", validate(loginSchema), controller.login);

  /**
   * @openapi
   * /api/auth/login-admin:
   *   post:
   *     summary: Masuk sebagai admin
   *     tags: [Autentikasi]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/LoginRequest'
   *     responses:
   *       200:
   *         description: Admin berhasil masuk; refresh token disimpan di cookie HttpOnly.
   *         headers:
   *           Set-Cookie:
   *             schema:
   *               type: string
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/AuthSession'
   *       400:
   *         description: Data masuk tidak valid.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ValidationErrorResponse'
   *       401:
   *         description: Kredensial admin tidak valid.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post("/login-admin", validate(loginSchema), controller.loginAdmin);

  /**
   * @openapi
   * /api/auth/forgot-password:
   *   post:
   *     summary: Meminta instruksi reset kata sandi
   *     tags: [Autentikasi]
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/EmailRequest'
   *     responses:
   *       202:
   *         description: Respons generik; pengiriman email belum dikonfigurasi.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ForgotPasswordResponse'
   *       400:
   *         description: Email tidak valid.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ValidationErrorResponse'
   */
  router.post(
    "/forgot-password",
    validate(forgotPasswordSchema),
    controller.forgotPassword,
  );

  /**
   * @openapi
   * /api/auth/refresh:
   *   post:
   *     summary: Memperbarui access token
   *     description: Memutar refresh token pada cookie HttpOnly setelah token lama dicabut.
   *     tags: [Autentikasi]
   *     security:
   *       - refreshCookie: []
   *     responses:
   *       200:
   *         description: Access token baru diterbitkan dan cookie refresh diperbarui.
   *         headers:
   *           Set-Cookie:
   *             schema:
   *               type: string
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/AuthSession'
   *       401:
   *         description: Refresh token tidak valid, kedaluwarsa, atau sudah digunakan.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.post("/refresh", controller.refresh);

  /**
   * @openapi
   * /api/auth/logout:
   *   post:
   *     summary: Keluar dari sesi
   *     description: Mencabut refresh token aktif dan menghapus cookie.
   *     tags: [Autentikasi]
   *     security:
   *       - refreshCookie: []
   *     responses:
   *       204:
   *         description: Cookie refresh dihapus.
   */
  router.post("/logout", controller.logout);

  /**
   * @openapi
   * /api/auth/change-password:
   *   put:
   *     summary: Mengubah kata sandi pegawai
   *     description: Admin dapat mengubah kata sandi akun pegawai berdasarkan userId.
   *     tags: [Autentikasi]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/ChangeUserPasswordRequest'
   *     responses:
   *       204:
   *         description: Kata sandi pegawai diubah dan semua sesi refresh pegawai tersebut dicabut.
   *       400:
   *         description: Kata sandi baru tidak valid.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ValidationErrorResponse'
   *       401:
   *         description: Access token tidak ada atau tidak valid.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       403:
   *         description: Hanya admin yang dapat mengubah kata sandi.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       404:
   *         description: Akun pegawai dengan userId tersebut tidak ditemukan.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.put(
    "/change-password",
    authenticate(authService.authenticateAccessToken),
    authorize([ROLES.ADMIN]),
    validate(changeUserPasswordSchema),
    controller.changeUserPassword,
  );

  /**
   * @openapi
   * /api/auth/me:
   *   get:
   *     summary: Mendapatkan profil pengguna saat ini
   *     tags: [Autentikasi]
   *     security:
   *       - bearerAuth: []
   *     responses:
   *       200:
   *         description: Profil terautentikasi.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 user:
   *                   $ref: '#/components/schemas/AuthUser'
   *               required: [user]
   *       401:
   *         description: Access token tidak valid atau kedaluwarsa.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.get(
    "/me",
    authenticate(authService.authenticateAccessToken),
    authorize([ROLES.USER, ROLES.ADMIN]),
    controller.me,
  );

  /**
   * @openapi
   * /api/auth/me:
   *   patch:
   *     summary: Mengubah nama/username dan email akun sendiri
   *     tags: [Autentikasi]
   *     security:
   *       - bearerAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/UpdateProfileRequest'
   *     responses:
   *       200:
   *         description: Profil pengguna berhasil diperbarui.
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 user:
   *                   $ref: '#/components/schemas/AuthUser'
   *               required: [user]
   *       400:
   *         description: Data profil tidak valid.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ValidationErrorResponse'
   *       401:
   *         description: Access token tidak valid atau kedaluwarsa.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   *       409:
   *         description: Email sudah digunakan oleh akun lain.
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  router.patch(
    "/me",
    authenticate(authService.authenticateAccessToken),
    authorize([ROLES.USER, ROLES.ADMIN]),
    validate(updateProfileSchema),
    controller.updateMe,
  );

  return router;
}

export default createAuthRouter;
