# AGENT.md — Panduan Arsitektur & Aturan Coding Proyek

Anda sedang bekerja di dalam repositori _monorepo_ _full-stack_ (`client/` dan `server/`) yang dibangun menggunakan **React**, **Express**, **Joi**, dan **PostgreSQL**. Patuhi seluruh aturan struktur, penulisan kode, dan alur kerja di bawah ini secara ketat.

## Overview Proyek

Aplikasi ini dibuat untuk UMKM Capcin Asweger dalam bidang F&B penjualan es cincau dengan nama aplikasi Capcinku. Fitur utamanya adalah kasir, ramalan stok & penjualan per hari berdasarkan cuaca dan jadwal kuliah, dan restocking stok cincau. Aplikasi ini mempunyai dua role yaitu admin dan pegawai. Admin dapat melihat peramalan stok & penjualan dan ringkasan dari GenAI serta melakukan restock dalam aplikasi. Pegawai dapat melakukan input pesanan kedalam aplikasi melalui fitur kasir untuk digitalisasi. Untuk pegawai terdapat mode mahir yang dapat diaktifkan oleh pegawai dimana dalam mode mahir pegawai dapat melihat ramalan stok dan memberikan feedback sedangkan jika off hanya dapat melihat fitur kasir.

## 1. Aturan Operasional Kritis

- **Manajemen Dependency (WAJIB):** DILARANG keras menginstal, menambah, memperbarui, atau menghapus paket npm apa pun (`npm install`, `yarn add`, `pnpm add`, atau mengedit `package.json`) tanpa meminta izin eksplisit dari pengguna terlebih dahulu. Sebutkan nama paket, kegunaannya, serta _workspace_ mana (`client` atau `server`) yang membutuhkannya, lalu tunggu persetujuan pengguna.
- **Role-Based Access Control (RBAC):** Aplikasi ini memiliki dua peran pengguna (_user role_) yang berbeda (misalnya `admin` dan `user`). Jangan pernah mencampur tampilan UI antar-_role_ atau melewati _middleware_ otorisasi di sisi _backend_.
- **Dilarang Melakukan Refactoring Tanpa Diminta:** Batasi perubahan hanya pada cakupan tugas yang diminta. Jangan mengubah nama folder atau merombak batas arsitektur kecuali diinstruksikan secara khusus.
- Ketika push di dalam origin. JANGAN PUSH LANGSUNG. buat pull request yang nanti akan di review dan di approve.

---

## 2. Struktur Repositori & Direktori

Jaga pemisahan yang ketat antara direktori `client/` dan `server/`:

```text
root/
├── client/                 # Frontend React
│   └── src/
│       ├── api/            # Konfigurasi HTTP client & fungsi pemanggil endpoint
│       ├── assets/         # Aset statis & global styles
│       ├── components/     # Komponen UI reusable (tidak terikat role tertentu)
│       ├── context/        # Global state (AuthContext)
│       ├── hooks/          # Custom React hooks
│       ├── layouts/        # Wrapper layout per role (AdminLayout, UserLayout, PublicLayout)
│       ├── pages/          # Halaman berdasarkan role: public/, admin/, user/
│       ├── routes/         # Definisi routing & penjaga rute (AppRoutes, ProtectedRoute)
│       └── utils/          # Fungsi helper murni & konstanta
└── server/                 # Backend Express + Joi + PostgreSQL
    ├── migrations/         # File migrasi tabel & skema database PostgreSQL
    └── src/
        ├── config/         # Variabel environment & konfigurasi koneksi pg Pool
        ├── controllers/    # Penanganan HTTP request & response (req, res, next)
        ├── exceptions/     # Custom error class
        ├── middlewares/    # Middleware Express
        ├── routes/         # Router Express yang dikelompokkan per domain/role
        ├── security/       # Helper autentikasi & keamanan (JWT TokenManager, hashing password)
        ├── services/       # Logika bisnis, query SQL, route, validator
        │   ├── admin/
        │   ├── auth/
        │   └── karyawan/
        └── utils/          # Fungsi helper umum & konstanta backend
```

---

## 3. Aturan Frontend (`client/`)

- **Pemisahan Peran (_Role Separation_):**
  - Tempatkan halaman khusus _role_ secara ketat di dalam `src/pages/<role>/`.
  - Komponen UI bersama (_shared_) ditempatkan di `src/components/`. Jangan pernah mengimpor komponen dari folder `admin/` ke dalam halaman `user/` atau sebaliknya.
  - Bungkus rute terproteksi dengan `<ProtectedRoute allowedRoles={[...]} />` dan _render_ di dalam _layout_ masing-masing _role_ (`AdminLayout` atau `UserLayout`).
- **Pemanggilan API:** Jangan pernah memanggil `fetch` atau `axios` secara langsung di dalam komponen halaman/UI. Pusatkan seluruh panggilan jaringan di `src/api/` dan gunakan melalui _custom hooks_ atau _handler_ asinkron yang bersih.
- **Konvensi Komponen:**
  - Gunakan _functional components_ dengan React Hooks.
  - Jaga agar komponen tetap kecil dan memiliki satu tanggung jawab (_single-purpose_); ekstrak logika kompleks ke dalam `src/hooks/`.
  - Hindari _inline styles_; gunakan sistem _styling_ CSS yang sudah ditetapkan proyek.

---

## 4. Aturan Backend (`server/`)

- **Arsitektur Berlapis (_Layered Architecture_):**
  1. **Routes (`src/routes/`):** Definisikan _endpoint_ dan rangkai _middleware_ dengan urutan persis seperti ini: `authenticate` -> `authorize([...])` -> `validate(schema)` -> `controller.method`.
  2. **Validations (`src/validations/`):** Setiap _endpoint_ `POST`, `PUT`, `PATCH`, dan `GET` berparameter WAJIB memiliki skema Joi yang sesuai. Jangan menulis skema Joi secara langsung (_inline_) di dalam _route_ atau _controller_.
  3. **Controllers (`src/controllers/`):** Ekstrak `req.body`, `req.params`, `req.query`, dan `req.user`. Panggil lapisan _service_ dan kembalikan kode status HTTP yang terstandar. **Dilarang keras menulis query SQL atau logika bisnis di dalam controller.**
  4. **Services (`src/services/`):** Berisi seluruh logika bisnis dan _query_ PostgreSQL. Selalu gunakan _parameterized queries_ (`$1, $2`) untuk mencegah _SQL injection_—jangan pernah menggabungkan string secara langsung ke dalam _query_ SQL.
- **Penanganan Error (_Error Handling_):** Lemparkan _custom operational error_ (misalnya `new AppError(message, statusCode)`) di dalam _service_ dan teruskan ke _middleware_ terpusat `errorHandler` melalui `next(err)`.

---

## 5. Konvensi Validasi Joi

- Ekspor skema yang dikelompokkan berdasarkan _resource_ (contoh: `createUserSchema`, `updateProfileSchema` di dalam `src/validations/user.schema.js`).
- Validasi `body`, `params`, dan `query` secara eksplisit menggunakan _middleware_ `validate` yang dapat digunakan ulang (_reusable_).
- Aktifkan penghapusan _field_ yang tidak dikenal (`stripUnknown: true`) pada _request body_ untuk mencegah celah keamanan _mass-assignment_.
- Kembalikan respons `400 Bad Request` yang jelas beserta detail kegagalan validasi.

---

## 6. Kualitas Kode & Linting (Oxlint)

- **Jalankan Linter Sebelum Selesai:** Selalu pastikan kode lolos pemeriksaan **Oxlint** (`npm run lint` di `client/` dan `server/`) tanpa error sebelum mengakhiri tugas.
- **Konfigurasi:** Gunakan file `.oxlintrc.json` di masing-masing workspace (`client/` untuk aturan React/Browser dan `server/` untuk aturan Node.js). Jangan menginstal ESLint karena proyek ini sudah menggunakan Oxlint.

## 7. Untuk AI Code Reviewer (PR Reviewer)

Jika kamu adalah AI reviewer, selalu gunakan bahasa Indonesia dalam review kecuali hal-hal teknis. Guidelines yang ada dalam file ini tetap berlaku dan pastikan di taati. Usahakan reviewnya tidak berbelit-belit dan memberi contoh serta solusi saat ada permasalahan
