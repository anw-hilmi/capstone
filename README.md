# Capcinku

Aplikasi full-stack dengan:
- **Frontend:** React + Vite (`client/`)
- **Backend:** Express + Joi (`server/`)

## Menjalankan Secara Lokal

### Prasyarat

- Node.js dan npm
- PostgreSQL 15 atau lebih baru
- Database PostgreSQL yang dapat diakses melalui connection string

### 1. Siapkan dan jalankan backend

Salin berkas konfigurasi contoh, lalu isi `DATABASE_URL` di `server/.env` dengan connection string database PostgreSQL:

```bash
cd server
cp .env.example .env
```

Setelah mengisi konfigurasi database dan secret autentikasi di `.env`, jalankan:

```bash
npm install
npx prisma db init
npm run dev
```

Perintah `npx prisma db init` menerapkan kontrak pada `src/prisma/contract.prisma` ke database dan membuat tabel beserta struktur database yang diperlukan.

Backend berjalan di `http://localhost:3000`.

### 2. Siapkan dan jalankan frontend

```bash
cd client
npm install
npm run dev
```

Frontend berjalan di `http://localhost:5173` dan meneruskan permintaan `/api/*` ke backend.

## Referensi Contract API
Pergi ke URL `http:localhost:3000/reference/` disana terdapat dokumentasi dan tempat testing API

## Autentikasi

- `POST /api/auth/register`: menerima `email`, `password`, dan opsional `name`; membuat akun pegawai.
- `POST /api/auth/login`: menerima `email` dan `password`; hanya menerima akun pegawai.
- `POST /api/auth/login-admin`: menerima `email` dan `password`; hanya menerima akun admin.
- `POST /api/auth/refresh`: menukar refresh token dari cookie HttpOnly dengan access token baru; refresh token diputar dan token lama dicabut. Pemakaian ulang token lama mencabut seluruh sesi aktif akun.
- `POST /api/auth/logout`: mencabut refresh token dan menghapus cookie.
- `POST /api/auth/forgot-password`: menerima `email` dan selalu memberi respons generik `202`. Pengiriman email dan penerbitan token reset belum dikonfigurasi.
- `GET /api/auth/me`: memerlukan header `Authorization: Bearer <accessToken>`.

Login dan register mengembalikan `accessToken`; refresh token disimpan sebagai hash di model Prisma `RefreshToken` dan dikirim lewat cookie `capcinku_refresh` beratribut HttpOnly. Cookie memakai `Secure` di production. Access token berlaku 15 menit, refresh token 7 hari. Logout mencabut refresh token; access token yang sudah diterbitkan tetap berlaku sampai kedaluwarsa. Password di-hash dan diverifikasi memakai Argon2id.

Kontrak database menyimpan pegawai sebagai `USER` dan admin sebagai `ADMIN`; API menampilkannya sebagai `employee` dan `admin`. Register publik hanya membuat pegawai. Siapkan `JWT_SECRET` dan `JWT_REFRESH_SECRET` di `server/.env` dengan nilai acak minimal 64 byte (contoh: `openssl rand -base64 64`). Atur `CLIENT_ORIGIN` sesuai origin frontend; default lokalnya `http://localhost:5173`. Dokumentasi OpenAPI dapat dilihat di `/openapi.json` atau `/reference`.
