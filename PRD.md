# PRD — Personal Money Tracker PWA (**Dompet**)

> [!NOTE]
> Dokumen ini dirancang sebagai acuan kerja (*single source of truth*) untuk membangun aplikasi **Personal Money Tracker** berbasis Web PWA yang cepat dipakai sehari-hari, sinkron otomatis antara HP dan laptop, dan nyaman dikerjakan secara bertahap.

---

## 1. Ringkasan Produk & Tujuan

### Latar Belakang
Mencatat pengeluaran harian sering berhenti di tengah jalan karena proses inputnya terlalu lambat (banyak kolom yang harus diisi), saldo tersebar di banyak dompet (Cash, Bank, E-Wallet), dan pengguna sulit melihat pola borosnya secara sekilas.

### Tujuan Utama
Membangun aplikasi web **Mobile-First PWA** pribadi yang:
1. **Super cepat untuk mencatat:** Input transaksi baru selesai dalam **< 5 detik** lewat *Quick Input 1 baris*.
2. **Akurat lintas dompet:** Memisahkan saldo Cash, Rekening Bank, dan E-Wallet, termasuk fitur transfer antar dompet tanpa mengacaukan total pengeluaran.
3. **Memberi kesadaran finansial secara visual:** Menampilkan sisa budget per kategori, jadwal langganan yang akan jatuh tempo, serta *Spending Heatmap* & grafik tren.
4. **Sinkron & terasa seperti aplikasi HP:** Data tersimpan aman di cloud (Supabase) dan bisa di-install ke *Home Screen* HP sebagai PWA.

---

## 2. Tech Stack & Arsitektur

| Layer | Teknologi | Alasan Pemilihan |
| :--- | :--- | :--- |
| **Framework** | Next.js (App Router) + TypeScript | Fullstack dalam 1 repo, type-safe, mudah dijadikan PWA |
| **Styling & UI** | Tailwind CSS + shadcn/ui + Lucide Icons | Cepat membangun tampilan minimalis modern + Light/Dark mode |
| **Database & Auth** | Supabase (PostgreSQL + Auth + RLS) | Gratis, login mudah, sinkron otomatis HP ↔ Laptop |
| **Visualisasi Grafik** | Recharts (atau custom SVG untuk Heatmap) | Ringan, responsif, mudah dikustomisasi untuk Dark Mode |
| **Validasi & Testing** | Zod + Vitest | Validasi form & *unit test* untuk parser Quick Input & kalkulasi |
| **Hosting** | Vercel | Deploy otomatis via Git, HTTPS bawaan (syarat wajib PWA) |

---

## 3. Alur Penggunaan Utama (User Flow)

```mermaid
flowchart LR
    A["Buka Aplikasi di HP (PWA)"] --> B{"Sudah Login?"}
    B -- Tidak --> C["Halaman Login (Email / Google)"]
    C --> D["Dashboard Utama"]
    B -- Ya --> D
    D --> E["Quick Input 1 Baris"]
    E --> F["Ketik: 'kopi 25rb gopay'"]
    F --> G["Auto-parse: Nominal, Kategori, Dompet"]
    G --> H["Klik Simpan (< 5 detik)"]
    H --> I["Saldo Dompet & Progress Budget Terupdate"]
```

---

## 4. Spesifikasi Fitur (Functional Requirements)

### F1. Autentikasi Simpel & Privasi Data
* Login menggunakan **Supabase Auth** (Email + Password atau Google OAuth).
* Semua tabel di PostgreSQL dilindungi **Row Level Security (RLS)** sehingga setiap pengguna hanya bisa membaca/mengubah datanya sendiri.
* Fitur **Hide Balance (Mode Privasi)**: tombol ikon mata di Dashboard untuk menyembunyikan angka saldo (`Rp ••••••`) saat membuka aplikasi di tempat umum.

### F2. Multi-Dompet (*Wallets*) & Transfer Antar Dompet
* Pengguna dapat menambah, mengubah, dan mengarsipkan dompet dengan tipe: `Cash`, `Bank`, `E-Wallet`, atau `Tabungan`.
* Setiap dompet menyimpan `initial_balance` dan menampilkan saldo terkini secara otomatis.
* **Transfer Antar Dompet:** Mendukung perpindahan saldo (misal `BCA → GoPay Rp 200.000` + opsional biaya admin `Rp 1.000`). Nominal transfer **tidak dihitung** sebagai pengeluaran bulanan (hanya biaya adminnya saja yang masuk kategori *Biaya Admin* jika ada).

### F3. Quick Input 1 Baris (*Natural Language Parser*)
* Input cepat berbasis teks natural yang diproses **langsung di client (instan, tanpa delay AI/API)** menggunakan *rule-based parser*:
  * **Contoh 1:** `kopi 25rb gopay` → Tipe: `expense`, Catatan: `Kopi`, Nominal: `25000`, Dompet: `GoPay`, Kategori: `Makan & Minum`.
  * **Contoh 2:** `bensin 50k cash` → Tipe: `expense`, Catatan: `Bensin`, Nominal: `50000`, Dompet: `Cash`, Kategori: `Transportasi`.
  * **Contoh 3:** `+gaji 7.5jt bca` atau `masuk 500rb bca` → Tipe: `income`, Nominal: `7500000` / `500000`, Dompet: `BCA`.
* **Aturan Parsing Nominal:** Mendukung akhiran `rb` / `k` (×1.000), `jt` (×1.000.000), angka polos (`25000`), dan pemisah titik/koma (`25.000`, `1.5jt`).
* **Live Preview Chips:** Saat mengetik, hasil deteksi (Nominal, Dompet, Kategori, Tanggal) langsung tampil sebagai *chip* di bawah kotak input yang bisa diklik untuk dikoreksi manual sebelum disimpan.
* Tetap sediakan tab/mode **Form Lengkap** jika pengguna ingin mengisi catatan panjang, mengubah tanggal lampau, atau melakukan transfer.

### F4. Budget Bulanan per Kategori
* Pengguna dapat menetapkan batas anggaran bulanan untuk tiap kategori pengeluaran (misal: *Makan & Minum Rp 1.500.000*, *Nongkrong Rp 400.000*).
* Menampilkan *progress bar* pemakaian bulan berjalan dengan 3 status visual:
  * **Aman (`< 75%`)**: Warna netral/hijau.
  * **Waspada (`75% – 99%`)**: Warna amber/kuning.
  * **Melewati Batas (`≥ 100%`)**: Warna merah lembut + menampilkan nominal selisih kelebihan (*overbudget*).
* Menampilkan estimasi **"Aman dibelanjakan hari ini"** (`sisa budget / sisa hari di bulan ini`).

### F5. Pelacak Langganan & Pengeluaran Rutin (*Subscriptions*)
* Menyimpan daftar tagihan rutin (Langganan AI, Spotify, iCloud, Listrik, Internet, Kos, Cicilan) dengan: nama, nominal, siklus (`bulanan` / `tahunan`), tanggal jatuh tempo (`1–31`), dompet default, dan kategori.
* Menampilkan total komitmen biaya rutin per bulan (*Fixed Monthly Cost*).
* **Pengingat di Dashboard:** Tagihan yang jatuh tempo dalam **H-3 hingga Hari-H** muncul sebagai kartu pengingat di Dashboard dengan tombol 1 klik **"Catat Sudah Bayar"** (otomatis membuat transaksi pengeluaran di tanggal hari ini).

### F6. Visualisasi Kaya (*Analytics*)
* **Kalender *Spending Heatmap*:** Grid kalender bulanan dengan 5 gradasi intensitas warna berdasarkan total pengeluaran harian (termasuk warna khusus untuk *No-Spend Day* / Rp 0). Klik salah satu tanggal untuk melihat daftar transaksi di hari tersebut.
* **Grafik Tren Pengeluaran:** Grafik batang/garis (*bar/area chart*) pengeluaran harian dalam 1 bulan atau perbandingan pemasukan vs pengeluaran 6 bulan terakhir.
* **Ringkasan per Kategori:** Daftar kategori terurut dari pengeluaran terbesar lengkap dengan persentase dan *progress bar* horizontal.

### F7. Pengalaman PWA (*Mobile-First*)
* Konfigurasi `manifest.ts` dengan `display: "standalone"`, ikon 192×192 & 512×512, dan warna `theme_color` yang menyesuaikan tema.
* Navigasi bawah (*Bottom Navigation Bar*) yang ramah ibu jari (*thumb-friendly*).

---

## 5. Rancangan Skema Database (Supabase / PostgreSQL)

> [!IMPORTANT]
> Simpan semua nilai uang dalam tipe **`BIGINT`** (bilangan bulat Rupiah, misalnya `25000`), **bukan `FLOAT`/`DOUBLE`**, untuk menghindari kesalahan presisi desimal.

```mermaid
erDiagram
    WALLETS ||--o{ TRANSACTIONS : "source wallet"
    WALLETS ||--o{ TRANSACTIONS : "destination wallet (transfer)"
    CATEGORIES ||--o{ TRANSACTIONS : "categorizes"
    CATEGORIES ||--o{ BUDGETS : "has monthly limit"
    WALLETS ||--o{ SUBSCRIPTIONS : "default wallet"
    CATEGORIES ||--o{ SUBSCRIPTIONS : "categorizes"

    WALLETS {
        uuid id PK
        uuid user_id FK
        text name
        text type "cash | bank | ewallet | savings"
        bigint initial_balance
        text color
        text icon
        boolean is_archived
        timestamptz created_at
    }

    CATEGORIES {
        uuid id PK
        uuid user_id FK
        text name
        text type "expense | income"
        text icon
        text color
        text[] keywords "untuk auto-detect Quick Input"
    }

    TRANSACTIONS {
        uuid id PK
        uuid user_id FK
        text type "expense | income | transfer"
        bigint amount
        uuid wallet_id FK
        uuid to_wallet_id FK "nullable, khusus transfer"
        uuid category_id FK "nullable jika transfer"
        text note
        date transaction_date
        timestamptz created_at
    }

    BUDGETS {
        uuid id PK
        uuid user_id FK
        uuid category_id FK
        int month "1-12"
        int year
        bigint amount_limit
    }

    SUBSCRIPTIONS {
        uuid id PK
        uuid user_id FK
        text name
        bigint amount
        text billing_cycle "monthly | yearly"
        int due_day "1-31"
        uuid wallet_id FK
        uuid category_id FK
        boolean is_active
        date last_paid_date "nullable"
    }
```

---

## 6. Roadmap Pengerjaan Bertahap (Solo Dev Friendly)

Agar pengerjaan terasa ringan dan cepat bisa langsung kamu pakai sendiri di HP:

* **Milestone 1 — Fondasi & Quick Input (Bisa langsung dipakai catat harian!)**
  * Setup Next.js + Tailwind + shadcn/ui + Light/Dark Mode.
  * Setup Supabase Auth + tabel `wallets`, `categories`, `transactions` + RLS.
  * Bangun **Quick Input Parser** (`src/lib/quick-parser.ts`) + *unit test* Vitest.
  * Halaman Dashboard + Tambah/Edit/Hapus Transaksi & Multi-Dompet (termasuk Transfer).
* **Milestone 2 — Kontrol Anggaran & Langganan**
  * Tabel `budgets` & `subscriptions`.
  * Halaman Budget bulanan + *progress bar* status warna.
  * Halaman Langganan + kartu pengingat H-3 di Dashboard dengan tombol *"Catat Sudah Bayar"*.
* **Milestone 3 — Visualisasi Kaya**
  * Halaman Analitik: Kalender *Spending Heatmap* interaktif + Grafik Tren + Breakdown Kategori.
* **Milestone 4 — PWA Polish & Deploy**
  * Tambah `manifest.ts`, ikon PWA, *loading skeletons*, *empty states*, dan deploy ke Vercel.
  * Install ke *Home Screen* HP dan mulai pakai setiap hari!
