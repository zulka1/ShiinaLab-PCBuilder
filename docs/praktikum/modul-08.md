# Dokumen Teknis Modul 8 — RESTful API dengan Route Handlers

Nama/NIM   : Ubaidulloh Zulkarnain / 105224024  
Repositori : https://github.com/zulka1/ShiinaLab-PCBuilder.git  

---

## 1. Daftar Endpoint

Aplikasi **ShiinaLab PC Builder** mengekspos **6 operasi RESTful API** di bawah prefix `/api/v1` untuk resource utama **`Komponen`** (`prisma.komponen`) dan relasi one-to-many **`Ulasan`** (`prisma.ulasan`). Metode `PUT` sengaja tidak diimplementasikan sehingga otomatis mengembalikan `405 Method Not Allowed`.

> *Catatan*: Berkas `docs/kebutuhan.md` belum tersedia pada repositori ini, sehingga kolom **Kebutuhan** menggunakan ID acuan `KEB-01` s.d. `KEB-06` yang konsisten dengan Tugas Pendahuluan Modul 8.

| No | Metode | Path di bawah `/api/v1` | Kebutuhan | Kode Status yang Mungkin |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `GET` | `/api/v1/komponen` | `KEB-01` — Daftar katalog komponen PC dengan paginasi (`halaman`, `batas`), filter (`kategori`, `tersedia`, `q`, `hargaMin`, `hargaMax`), dan pengurutan (`urutkan`) | `200`, `400`, `405`, `500` |
| 2 | `POST` | `/api/v1/komponen` | `KEB-02` — Menambahkan komponen PC baru ke katalog (menyertakan header `Location`) | `201`, `400`, `405`, `409`, `422`, `500` |
| 3 | `GET` | `/api/v1/komponen/{id}` | `KEB-03` — Mengambil detail satu komponen PC berdasarkan `id` | `200`, `400`, `404`, `405`, `500` |
| 4 | `PATCH` | `/api/v1/komponen/{id}` | `KEB-04` — Memperbarui sebagian data komponen PC (minimal 1 field) | `200`, `400`, `404`, `405`, `409`, `422`, `500` |
| 5 | `DELETE` | `/api/v1/komponen/{id}` | `KEB-05` — Menghapus komponen PC yang tidak memiliki relasi ulasan | `204`, `400`, `404`, `405`, `409`, `500` |
| 6 | `GET` | `/api/v1/komponen/{id}/ulasan` | `KEB-06` — Mengambil daftar ulasan milik komponen `{id}` dengan paginasi dan filter `nilaiMin` | `200`, `400`, `404`, `405`, `500` |

---

## 2. Implementasi Route Handler dan Validasi

### Struktur Folder `app/api/v1` dan Helper Problem Details
```text
app/api/v1/komponen/
├── route.ts                 # GET (koleksi + $transaction), POST (create + Location)
└── [id]/
    ├── route.ts             # GET (detail), PATCH (parsial), DELETE (cek relasi + 204)
    └── ulasan/
        └── route.ts         # GET (relasi Ulasan dari Komponen)

lib/
├── skema.ts                 # Skema Zod bersama (Form Modul 5 + REST API v1)
└── api-problem.ts           # Helper RFC 9457 (application/problem+json)
```

> *Catatan lokasi helper*: Helper Problem Details ditempatkan pada `lib/api-problem.ts` dan diimpor oleh seluruh handler di `app/api/v1/komponen/**`. Fungsi utamanya mencakup:
> - `problemResponse(problem, init)` — membentuk respons dengan header eksplisit `Content-Type: application/problem+json`.
> - `bacaJsonBody(request, instance)` — mem-parse `request.json()` dan menolak JSON rusak atau non-objek dengan status `400`.
> - `bacaIdParam(rawId, instance)` — memvalidasi path parameter `id` menggunakan `skemaIdPositif`; mengembalikan `400` jika tidak valid.
> - `problemValidasi(error, options)` — memetakan `z.ZodError` menjadi `422` (default untuk validasi body) beserta array `errors` (`field`, `message`, `code`).
> - `problemQueryTidakValid`, `problemTidakDitemukan` (`404`), `problemKonflik` (`409`), `problemServer` (`500`), dan `ambilQueryObject`.

Pada handler dinamis `[id]`, argumen kedua memakai `params: Promise<{ id: string }>` dan di-`await` (`const { id: rawId } = await context.params;`) sesuai spesifikasi Next.js 16 sebelum divalidasi dan diteruskan ke kueri Prisma.

### Skema Zod yang Dipakai (`lib/skema.ts`)
Skema formulir lama (`skemaKomponen`, `skemaUlasan`, `skemaMasuk`, `skemaDaftar`) tetap dipertahankan agar fitur Modul 5–7 tidak berubah. Skema tambahan khusus API:
1. **Body `POST` (`skemaBuatKomponen`)**:
   - `nama`: `string` trim, 3–100 karakter (menggunakan ulang `skemaKomponen.shape.nama`).
   - `kategori`: `z.enum(kategoriKomponen)` (`Processor`, `Motherboard`, `GraphicsCard`, `Memory`, `Storage`, `PowerSupply`, `Case`, `Cooler`).
   - `harga`: `number` integer, `10.000` s.d. `100.000.000`.
   - `deskripsi`: `string` trim, 10–300 karakter (menggunakan ulang `skemaKomponen.shape.deskripsi`).
   - `tersedia`: `boolean`, default `true`.
   - `gambar`: `string` trim maks. 500 karakter, opsional/nullable.
2. **Body `PATCH` (`skemaUbahKomponen`)**:
   - Seluruh field di atas dibuat `.optional()` tanpa `.default(true)` pada `tersedia` agar nilai lama tidak tertimpa.
   - Dilengkapi `.refine((data) => Object.values(data).some((nilai) => nilai !== undefined))` untuk menolak body kosong `{}` dengan `422`.
3. **Parameter Path (`skemaIdPositif`)**:
   - `string` trim cocok regex `/^[1-9]\d*$/`, dikonversi ke `number` integer positif maks. `2_147_483_647` (INT4 PostgreSQL), sehingga menolak `abc`, `0`, `-5`, `1.5`, maupun overflow integer.
4. **Parameter Kueri (`skemaQueryKomponen` dan `skemaQueryUlasan`)**:
   - `halaman`: integer >= 1 (default `1`).
   - `batas`: integer `1`–`50` (default `10`).
   - Filter koleksi: `kategori` (enum), `tersedia` (`z.stringbool()`), `q` (maks. 100 karakter), `hargaMin`/`hargaMax` (integer >= 0, dengan `.refine` `hargaMin <= hargaMax`), dan `urutkan` (enum 6 opsi).
   - Filter ulasan: `nilaiMin` (integer `1`–`5`).

### Aturan Pemetaan Hasil ke Kode Status
| Kode Status | Kondisi Pemicu |
| :---: | :--- |
| **`400 Bad Request`** | Body bukan JSON valid / bukan objek JSON (`bacaJsonBody`), parameter path `id` bukan integer positif (`bacaIdParam`), atau parameter query melanggar aturan (`batas=500`, `kategori` salah, `hargaMin > hargaMax`). |
| **`404 Not Found`** | Resource `Komponen` tidak ditemukan pada `findUnique` (`GET` detail, `GET` ulasan, `DELETE`) atau Prisma melempar `P2025` pada `update`/`delete`. |
| **`409 Conflict`** | `DELETE` pada `Komponen` yang masih memiliki `Ulasan` terkait (`_count.ulasan > 0` atau galat FK `P2003` karena `onDelete: Restrict`), atau `POST`/`PATCH` melanggar unique constraint `nama` (`P2002`). |
| **`422 Unprocessable Content`** | Sintaks JSON valid, tetapi isi melanggar skema Zod (`skemaBuatKomponen` / `skemaUbahKomponen`), termasuk `PATCH` dengan body kosong `{}`. |

---

## 3. Format Galat Problem Details

Seluruh respons galat mengikuti **RFC 9457** dengan header `Content-Type: application/problem+json` tanpa membocorkan stack trace, query SQL, atau pesan internal Prisma.

### a. Contoh Respons `400 Bad Request` (`GET /api/v1/komponen?batas=500`)
```http
HTTP/1.1 400 Bad Request
content-type: application/problem+json

{
  "type": "https://shiinalab.local/problems/invalid-query",
  "title": "Parameter Query Tidak Valid",
  "status": 400,
  "detail": "Satu atau lebih parameter query tidak valid.",
  "instance": "/api/v1/komponen?batas=500",
  "errors": [
    {
      "field": "batas",
      "message": "Parameter batas maksimal 50",
      "code": "too_big"
    }
  ]
}
```

### b. Contoh Respons `404 Not Found` (`GET /api/v1/komponen/999999`)
```http
HTTP/1.1 404 Not Found
content-type: application/problem+json

{
  "type": "https://shiinalab.local/problems/not-found",
  "title": "Resource Tidak Ditemukan",
  "status": 404,
  "detail": "Komponen dengan ID 999999 tidak ditemukan.",
  "instance": "/api/v1/komponen/999999"
}
```

### c. Contoh Respons `409 Conflict` (`DELETE /api/v1/komponen/18`)
```http
HTTP/1.1 409 Conflict
content-type: application/problem+json

{
  "type": "https://shiinalab.local/problems/conflict",
  "title": "Konflik Data",
  "status": 409,
  "detail": "Komponen dengan ID 18 tidak dapat dihapus karena masih memiliki 1 ulasan terkait (aturan onDelete: Restrict).",
  "instance": "/api/v1/komponen/18"
}
```

### d. Contoh Respons `422 Unprocessable Content` (`POST /api/v1/komponen` dengan isi invalid)
```http
HTTP/1.1 422 Unprocessable Content
content-type: application/problem+json

{
  "type": "https://shiinalab.local/problems/validation-error",
  "title": "Validasi Isi Gagal",
  "status": 422,
  "detail": "Satu atau lebih data yang dikirim tidak memenuhi ketentuan validasi.",
  "instance": "/api/v1/komponen",
  "errors": [
    {
      "field": "nama",
      "message": "Nama komponen minimal 3 karakter",
      "code": "too_small"
    },
    {
      "field": "kategori",
      "message": "Kategori komponen tidak valid",
      "code": "invalid_value"
    },
    {
      "field": "harga",
      "message": "Harga minimal Rp10.000",
      "code": "too_small"
    },
    {
      "field": "deskripsi",
      "message": "Deskripsi minimal 10 karakter",
      "code": "too_small"
    }
  ]
}
```

---

## 4. Spesifikasi OpenAPI

- **Berkas spesifikasi**: [docs/api/openapi.yaml](../api/openapi.yaml) (OpenAPI `3.1.0`, `servers: /api/v1`, `security: []`, 6 operasi dengan `operationId` unik, seluruh skema/parameter/respons galat menggunakan `components` + `$ref`).
- **Konfigurasi linter**: [redocly.yaml](../../redocly.yaml).
- **Dokumentasi HTML statis**: [docs/api/index.html](../api/index.html) (`304 KiB`, dibangkitkan dengan `npx @redocly/cli build-docs docs/api/openapi.yaml -o docs/api/index.html`).

### Keluaran `npx @redocly/cli lint docs/api/openapi.yaml`
```text
validating docs\api\openapi.yaml...
docs\api\openapi.yaml: validated in 111ms

Woohoo! Your API description is valid. 🎉
```

### Selisih yang Ditemukan dan Perbaikannya
1. **Galat sintaks YAML pada contoh `ConflictProblem` (baris 608)**: Teks `detail` memuat substring `onDelete: Restrict` tanpa tanda kutip sehingga YAML parser menafsirkannya sebagai mapping bersarang. **Perbaikan**: Membungkus nilai string `detail` dengan tanda kutip ganda.
2. **Peringatan `no-server-example.com` pada `servers[0].url`**: Semula disetel `http://localhost:3000/api/v1` sehingga memicu 1 warning Redocly. **Perbaikan**: Menyesuaikan `servers[0].url` menjadi `/api/v1` (server lokal relatif) sehingga hasil lint bersih **0 error dan 0 warning**.
3. **Tipe nullable OpenAPI 3.1**: Field `gambar` (`String?` di Prisma) ditulis menggunakan `type: [string, "null"]` sesuai standar JSON Schema OpenAPI 3.1.0, bukan `nullable: true` (sintaks 3.0).

---

## 5. Hasil Pengujian Manual

Pengujian dilakukan terhadap server lokal (`http://localhost:3000`) menggunakan database PostgreSQL dummy lokal. Komponen berulasan nyata dari seed memiliki **ID `18`**, sedangkan komponen dummy baru hasil `POST` memperoleh **ID `46`** lalu dihapus kembali pada uji `DELETE` agar data tetap bersih.

### Tabel Kasus Uji (`curl`)
| No | Permintaan | Status Harapan | Status Aktual | Header / Catatan Kunci | Lulus/Gagal |
| :-: | :--- | :---: | :---: | :--- | :---: |
| 1 | `GET /api/v1/komponen?batas=2` | `200` | `200` | `application/json`, data & meta paginasi | **Lulus** |
| 2 | `GET /api/v1/komponen?batas=500` | `400` | `400` | `application/problem+json` | **Lulus** |
| 3 | `GET /api/v1/komponen/18` | `200` | `200` | `application/json` | **Lulus** |
| 4 | `GET /api/v1/komponen/abc` | `400` | `400` | `application/problem+json` | **Lulus** |
| 5 | `GET /api/v1/komponen/999999` | `404` | `404` | `application/problem+json` | **Lulus** |
| 6 | `POST /api/v1/komponen` (body valid) | `201` | `201` | `Location: /api/v1/komponen/46` | **Lulus** |
| 7 | `POST /api/v1/komponen` (JSON rusak `{nama: rusak`) | `400` | `400` | `application/problem+json` | **Lulus** |
| 8 | `POST /api/v1/komponen` (isi invalid) | `422` | `422` | `application/problem+json`, daftar `errors` | **Lulus** |
| 9 | `PATCH /api/v1/komponen/46` (`{"harga":8500000,"tersedia":false}`) | `200` | `200` | `application/json`, pembaruan parsial | **Lulus** |
| 10 | `PATCH /api/v1/komponen/46` (`{}`) | `422` | `422` | `application/problem+json` | **Lulus** |
| 11 | `DELETE /api/v1/komponen/46` (tanpa relasi) | `204` | `204` | Body kosong (`0 byte`) | **Lulus** |
| 12 | `DELETE /api/v1/komponen/46` (hapus ulang) | `404` | `404` | `application/problem+json` | **Lulus** |
| 13 | `DELETE /api/v1/komponen/18` (masih punya ulasan) | `409` | `409` | `application/problem+json` | **Lulus** |
| 14 | `GET /api/v1/komponen/18/ulasan` | `200` | `200` | `application/json`, daftar relasi ulasan | **Lulus** |
| 15 | `PUT /api/v1/komponen/18` | `405` | `405` | Metode tidak diekspor | **Lulus** |
| 16 | `OPTIONS /api/v1/komponen/18` *(tambahan)* | `204` | `204` | `Allow: DELETE, GET, HEAD, OPTIONS, PATCH` | **Lulus** |

- **Persentase kasus lulus**: **15 / 15 kasus wajib = 100%** (16 / 16 termasuk `OPTIONS`), melampaui target minimal **90%**.
- **Pemeriksaan statis**:
  - `npx tsc --noEmit`: **Lulus** (exit code 0).
  - `npx @redocly/cli lint docs/api/openapi.yaml`: **Lulus** (0 error, 0 warning).
  - `npm run lint`: **0 error dan 0 warning** pada seluruh berkas Modul 8 (`lib/skema.ts`, `lib/api-problem.ts`, `app/api/v1/komponen/**`). *(Catatan: terdapat 10 error `@typescript-eslint/no-explicit-any` eksisting pada berkas lama `scripts/test-crypto.ts` di luar lingkup Modul 8.)*

### Bukti Pengujian (Keluaran `curl` & Tangkapan Layar)
```text
ID_BERULASAN:18
T1  | GET /komponen?batas=2      | EXP=200 | ACT=200 | PASS | CT=content-type: application/json
T2  | GET /komponen?batas=500    | EXP=400 | ACT=400 | PASS | CT=content-type: application/problem+json
T3  | GET detail valid           | EXP=200 | ACT=200 | PASS | CT=content-type: application/json
T4  | GET detail ID abc          | EXP=400 | ACT=400 | PASS | CT=content-type: application/problem+json
T5  | GET detail ID tidak ada    | EXP=404 | ACT=404 | PASS | CT=content-type: application/problem+json
T6  | POST valid                 | EXP=201 | ACT=201 | PASS | LOC=location: /api/v1/komponen/46
T7  | POST JSON rusak            | EXP=400 | ACT=400 | PASS | CT=content-type: application/problem+json
T8  | POST isi invalid           | EXP=422 | ACT=422 | PASS | CT=content-type: application/problem+json
T9  | PATCH valid                | EXP=200 | ACT=200 | PASS | CT=content-type: application/json
T10 | PATCH {}                   | EXP=422 | ACT=422 | PASS | CT=content-type: application/problem+json
T11 | DELETE tanpa relasi        | EXP=204 | ACT=204 | PASS | BODYLEN=0
T12 | DELETE ulang ID tersebut   | EXP=404 | ACT=404 | PASS | CT=content-type: application/problem+json
T13 | DELETE dengan relasi       | EXP=409 | ACT=409 | PASS | CT=content-type: application/problem+json
T14 | GET ulasan                 | EXP=200 | ACT=200 | PASS | CT=content-type: application/json
T15 | PUT detail                 | EXP=405 | ACT=405 | PASS | BODYLEN=0
T16 | OPTIONS detail             | EXP=204 | ACT=204 | PASS | ALLOW=allow: DELETE, GET, HEAD, OPTIONS, PATCH
```

### Bukti Pengujian Koleksi Thunder Client (6/6 Assertion Lulus)
Pengujian ulang 6 kasus inti menggunakan **Thunder Client Collection Runner** (`1 Iterations Passed / 0 Iterations Failed`, seluruh assertion `ResponseCode` bernilai `1/1` lulus):

![Hasil Collection Runner Thunder Client Modul 8](images/modul8/thunder-runner.jpg)

---

## 6. Keputusan Teknis dan Kendala

1. **Pemisahan `400 Bad Request` vs `422 Unprocessable Content` (RFC 9110 §15.5.1 & §15.5.21, RFC 9457)**:
   - `400` digunakan untuk kesalahan sintaks/struktur permintaan sebelum masuk ke validasi domain: JSON rusak saat `request.json()`, payload bukan objek JSON, parameter path `id` bukan integer positif, dan parameter query tidak sah (`batas=500`).
   - `422` digunakan ketika sintaks JSON sudah sah dan berhasil di-parse, tetapi isi payload melanggar aturan semantik/domain pada Zod (misalnya `harga < 10000`, `kategori` di luar enum, atau `PATCH {}` tanpa field yang diubah).
   - Seluruhnya dikembalikan dalam format seragam `application/problem+json` (RFC 9457) agar klien dapat memproses galat secara terstruktur melalui `status`, `title`, `detail`, `instance`, dan `errors`.
2. **Penolakan `409 Conflict` pada `DELETE` (RFC 9110 §15.5.10)**:
   - Pada `prisma/schema.prisma`, relasi `Ulasan.komponen` menerapkan aturan `onDelete: Restrict`. Jika komponen yang masih memiliki ulasan langsung dihapus, PostgreSQL/Prisma akan gagal dengan galat foreign key (`P2003`).
   - API memilih menghitung relasi (`_count.ulasan`) dan mengembalikan `409 Conflict` (serta menangkap `P2003` sebagai pengaman race condition) agar data ulasan tidak terhapus diam-diam dan klien mendapat informasi konflik state yang jelas.
3. **Batas Maksimum Paginasi (`batas <= 50`) dan Transaksi Atomik**:
   - Pembatasan `batas` maksimum `50` di sisi server melindungi PostgreSQL dan memori aplikasi dari permintaan berlebih (misalnya `batas=1000000`).
   - Kueri `findMany` dan `count` dibungkus dalam `prisma.$transaction([...])` agar nilai `meta.total` konsisten dengan cuplikan `data` pada saat yang sama.
4. **Struktur Path `/api/v1/komponen` dan Peniadaan `PUT`**:
   - Prefix `/api/v1` memisahkan kontrak API dari rute halaman (`page.tsx`) sekaligus menyiapkan versioning kontrak jika kelak terjadi perubahan breaking (`/api/v2`).
   - `PUT` (penggantian penuh representasi sesuai RFC 9110 §9.3.4) tidak diekspor karena kebutuhan produk hanya pembaruan parsial (`PATCH`), sehingga Next.js otomatis merespons `405 Method Not Allowed` dan menyusun header `Allow` pada `OPTIONS`.
5. **Kendala yang Ditemui**:
   - Pada Windows PowerShell 5.1, `npx` terblokir `ExecutionPolicy` (`npx.ps1`) dan pengutipan JSON inline pada `curl.exe -d '{"..."}'` menghilangkan tanda kutip ganda sehingga sempat memicu `400`. Solusinya menggunakan `npx.cmd` / `node .\node_modules\typescript\bin\tsc` serta mengirim body JSON via berkas sementara (`--data-binary "@file"`).

---

## 7. Catatan Pemanfaatan AI

- **Alat yang digunakan**: Antigravity (coding assistant berbasis AI di IDE).
- **Perintah utama per tahap**:
  1. Inspeksi read-only repositori (model Prisma, skema Zod lama, seed, dan fitur eksisting) tanpa mengubah schema atau membaca `.env`.
  2. Penambahan skema Zod API (`skemaBuatKomponen`, `skemaUbahKomponen`, `skemaQueryKomponen`, `skemaQueryUlasan`, `skemaIdPositif`) dan helper Problem Details RFC 9457 (`lib/api-problem.ts`).
  3. Pembuatan enam Route Handlers di `app/api/v1/komponen/route.ts`, `app/api/v1/komponen/[id]/route.ts`, dan `app/api/v1/komponen/[id]/ulasan/route.ts`.
  4. Penyusunan spesifikasi OpenAPI 3.1.0 (`docs/api/openapi.yaml`), `redocly.yaml`, build dokumentasi (`docs/api/index.html`), pengujian `curl`, dan penyusunan draf `docs/praktikum/modul-08.md`.
- **Bagian yang digunakan**: Struktur helper RFC 9457, skema validasi Zod v4, implementasi keenam Route Handlers, spesifikasi OpenAPI 3.1, serta kerangka tabel uji dan dokumen teknis.
- **Cara verifikasi**:
  - Menjalankan pemeriksaan tipe TypeScript (`tsc --noEmit`) — lulus tanpa error.
  - Menjalankan Redocly CLI (`npx @redocly/cli lint docs/api/openapi.yaml` dan `build-docs`) — valid 0 error, 0 warning, dan 6 operasi tampil di `docs/api/index.html`.
  - Menjalankan 15 kasus uji `curl` + `OPTIONS` secara langsung terhadap server lokal (`http://localhost:3000`) dan memeriksa status HTTP, header `Content-Type`, `Location`, `Allow`, serta kesesuaian body pada data dummy PostgreSQL lokal.
  - Meninjau ulang setiap berkas yang dibuat/diubah untuk memastikan form dan fitur Modul 5–7 tetap utuh.
