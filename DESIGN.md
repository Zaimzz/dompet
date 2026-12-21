# DESIGN.md — Sistem Desain & UI Blueprint (**Dompet**)

> [!TIP]
> Gaya visual aplikasi ini mengusung **Clean Minimalis Modern** (terinspirasi dari *Apple, Linear, dan Monarch Money*) dengan dukungan penuh **Light Mode & Dark Mode**. Fokus utamanya: tenang dilihat, angka uang super jelas, dan nyaman dioperasikan dengan satu tangan di HP.

---

## 1. Prinsip Desain

1. **Clarity First (Angka adalah Bintang Utama):** Nominal uang harus langsung terbaca dalam sekejap menggunakan *tabular numerals* (`tabular-nums`) agar digit ribuan sejajar rapi secara vertikal.
2. **Thumb-Friendly Mobile-First:** Semua aksi yang sering dilakukan (terutama tombol **+ Catat / Quick Input** dan perpindahan tab) berada di area bawah layar yang mudah dijangkau ibu jari.
3. **Tenang & Tidak Bising:** Hindari penggunaan warna mencolok di mana-mana. Gunakan warna netral (putih/abu-abu halus di Light Mode, *charcoal/zinc* di Dark Mode) untuk 90% tampilan, dan simpan warna aksen hanya untuk status keuangan (pemasukan, pengeluaran, peringatan budget).
4. **Instant Feedback:** Setiap ketikan di *Quick Input* langsung menampilkan preview *chip* secara *real-time* tanpa terasa lambat.

---

## 2. Sistem Warna — **Calm Wealth (Warm Stone + Forest Emerald)**

Gunakan sistem token CSS Variables (OKLCH di `app/globals.css`, kompatibel langsung dengan Tailwind CSS & shadcn/ui).

### A. Surface & Neutral Tokens

| Token | Light Mode | Dark Mode | Penggunaan |
| :--- | :--- | :--- | :--- |
| `--background` | `#FAF9F6` *(Warm Stone)* | `#0F0E0D` *(Deep Warm Charcoal)* | Latar belakang utama halaman |
| `--card` | `#FFFFFF` *(Pure White)* | `#1A1816` *(Elevated Charcoal)* | Kartu (*card*), *bottom sheet*, modal |
| `--secondary` / `--muted` | `#F5F5F4` (`stone-100`) | `#262421` *(Warm Dark)* | Input field, badge netral, hover state |
| `--border` | `#E7E5E4` (`stone-200`) | `white / 10%` | Garis pemisah tipis (`1px`) |
| `--foreground` | `#1C1917` (`stone-900`) | `#F5F5F4` (`stone-100`) | Judul, nominal saldo utama |
| `--muted-foreground` | `#78716C` (`stone-500`) | `#A8A29E` (`stone-400`) | Label kategori, tanggal, subjudul |

### B. Brand & Semantic Finance Colors

| Fungsi | Light Mode | Dark Mode | Penggunaan |
| :--- | :--- | :--- | :--- |
| **Primary Brand (Forest Emerald)** | `#047857` (teks putih hangat) | `#34D399` (teks gelap) | Tombol utama (*Simpan*, *Tambah*), logo, *active pill*, focus ring |
| **Income (Masuk)** | `#059669` (`emerald-600`) | `#34D399` (`emerald-400`) | Angka `+Rp ...`, indikator tren positif |
| **Expense (Keluar)** | `#1C1917` atau `#E11D48` (`rose-600`) | `#F5F5F4` atau `#FB7185` (`rose-400`) | Pengeluaran reguler (netral) / *overbudget* (rose) |
| **Transfer** | `#2563EB` (`blue-600`) | `#60A5FA` (`blue-400`) | Ikon & label transfer antar dompet |
| **Warning (75–99%)** | `#D97706` (`amber-600`) | `#FBBF24` (`amber-400`) | Budget hampir habis & tagihan H-3 |

> [!NOTE]
> **Tips Visual Minimalis:** Di daftar transaksi, nominal pengeluaran tidak harus selalu berwarna merah terang agar tidak membuat mata lelah. Cukup pakai warna teks utama (`--text-primary`) dengan tanda minus (`-Rp 25.000`), sementara pemasukan diberi warna **Emerald** (`+Rp 5.000.000`). Simpan warna merah (**Rose**) khusus untuk peringatan *overbudget* atau tombol hapus.

### C. Skala Warna *Spending Heatmap* (5 Level)

| Level | Kondisi | Light Mode | Dark Mode |
| :--- | :--- | :--- | :--- |
| **Level 0** | *No-Spend Day* (Rp 0) | `#ECFDF5` (hijau sangat lembut) | `#064E3B` (emerald gelap) |
| **Level 1** | Pengeluaran ringan | `#F4F4F5` (`zinc-100`) | `#27272A` (`zinc-800`) |
| **Level 2** | Pengeluaran sedang | `#FDE68A` (`amber-200`) | `#78350F` (`amber-900`) |
| **Level 3** | Pengeluaran tinggi | `#FDBA74` (`orange-300`) | `#9A3412` (`orange-800`) |
| **Level 4** | Sangat boros (*spike*) | `#FDA4AF` (`rose-300`) | `#9F1239` (`rose-800`) |

---

## 3. Tipografi & Format Angka

* **Font Utama:** `Plus Jakarta Sans` atau `Inter` (via `next/font/google`).
* **Wajib untuk semua angka uang:** Tambahkan class Tailwind `tabular-nums tracking-tight`.
* **Hierarki Ukuran:**
  * **Hero Balance (Saldo Total):** `text-3xl sm:text-4xl font-bold tracking-tight tabular-nums`
  * **Page Title:** `text-xl font-semibold tracking-tight`
  * **Section Header:** `text-xs font-medium uppercase tracking-wider text-muted-foreground`
  * **Transaction Amount:** `text-sm font-semibold tabular-nums`
  * **Body / Note:** `text-sm font-normal`
  * **Caption / Metadata:** `text-xs text-muted-foreground`
* **Format Rupiah:** Gunakan `Intl.NumberFormat('id-ID')` tanpa desimal: `Rp 25.000` (bukan `Rp25.000,00`).

---

## 4. Struktur Layout & Navigasi

### Mobile Layout (`< 768px` — Prioritas Utama)
* **Top Bar (tinggi `56px`):** Nama bulan aktif (dengan panah `<` `>` ganti bulan) di kiri, tombol **Toggle Dark Mode** & **Avatar/Settings** di kanan.
* **Content Area:** Padding horizontal `px-4`, jarak antar section `space-y-6`, padding bawah ekstra `pb-24` agar tidak tertutup *bottom bar*.
* **Bottom Navigation Bar (fixed, tinggi `64px` + `env(safe-area-inset-bottom)`):**
  1. **Home** (Dashboard)
  2. **Transaksi** (Riwayat + Filter)
  3. **Tombol `+` Tengah (Menonjol / Elevated Pill)** → Membuka *Quick Input Drawer*
  4. **Budget** (Anggaran & Langganan)
  5. **Analitik** (Heatmap & Grafik)

### Desktop Layout (`≥ 768px`)
* **Left Sidebar (`w-60`):** Logo **Dompet**, 4 menu navigasi + tombol besar **+ Catat Transaksi** (shortcut keyboard `N` atau `/`), dan toggle Light/Dark Mode di bagian bawah.
* **Main Container:** `max-w-4xl mx-auto px-8 py-8` agar kartu tidak melebar berlebihan di layar lebar.

---

## 5. Blueprint Layar Utama

### 1. Dashboard (Home)
Urutan dari atas ke bawah:
1. **Hero Balance Card:**
   * Label *"Total Saldo"* + tombol ikon mata 👁️ (*hide/show*).
   * Nominal besar (`Rp 12.450.000`).
   * 2 ringkasan mini di bawahnya: `Masuk bulan ini` (hijau) & `Keluar bulan ini`.
2. **Inline Quick Input Bar (Opsional di atas atau lewat tombol `+`):**
   * Kotak input ringan dengan placeholder: *"Ketik cepat: kopi 25rb gopay..."* → begitu diketik, muncul tombol kirim.
3. **Wallet Strip (Horizontal Scroll):**
   * Kartu kecil horizontal untuk tiap dompet (`BCA`, `GoPay`, `Cash`, `OVO`) dengan nama, ikon kecil, dan saldo saat ini + tombol `+ Dompet`.
4. **Banner Pengingat Tagihan *(hanya muncul jika ada langganan H-3)*:**
   * Kartu aksen amber lembut: *"Spotify Rp 54.990 jatuh tempo besok"* + tombol kecil **"Bayar"**.
5. **Transaksi Terakhir (5 item):**
   * Tiap baris: Ikon kategori (bulat lembut) | Judul catatan + nama dompet & tanggal | Nominal di kanan.

### 2. Quick Input Drawer (*Bottom Sheet* di HP / *Modal* di Desktop)
* Tab kecil di atas: **Quick** | **Manual** | **Transfer**.
* Di tab **Quick**:
  * Input teks besar yang langsung *auto-focus* saat drawer terbuka.
  * Di bawah input, tampil **Live Parsed Preview Chips**:
    * `[💸 Rp 25.000]` `[🍔 Makan & Minum]` `[💳 GoPay]` `[📅 Hari ini]`
  * Setiap *chip* bisa diklik untuk mengganti hasil deteksi secara instan.
  * Tombol penuh di bawah: **Simpan Transaksi** (`Enter` langsung simpan).

### 3. Halaman Budget & Langganan
* Menggunakan *Segmented Control* di atas: **`Budget`** | **`Langganan`**.
* **Tab Budget:**
  * Ringkasan total terpakai vs total budget + info *"Aman dibelanjakan hari ini: Rp 85.000"*.
  * Daftar kartu kategori dengan *progress bar* tipis (`h-2 rounded-full`), nominal terpakai, dan sisa budget.
* **Tab Langganan:**
  * Kartu ringkasan *"Total Komitmen Bulanan: Rp 420.000"*.
  * Daftar langganan terurut berdasarkan tanggal jatuh tempo terdekat, dengan badge status (`Lunas bulan ini` / `Jatuh tempo 2 hari lagi`).

### 4. Halaman Analitik
* **Kartu 1 — Kalender *Spending Heatmap*:**
  * Grid 7 kolom (Sen–Min) berisi kotak tanggal (`rounded-md`).
  * Legenda 5 tingkat warna di sudut kanan atas.
  * Klik tanggal mana saja → muncul daftar transaksi hari itu di bawah kalender.
* **Kartu 2 — Grafik Tren:**
  * *Bar chart* minimalis (tanpa garis grid berlebihan, sudut batang atas `rounded-t-md`, *tooltip* bersih saat disentuh/hover).
* **Kartu 3 — Top Kategori Pengeluaran:**
  * Daftar kategori dengan persentase dan bar horizontal proporsional.

---

## 6. Detail Komponen & Micro-Interactions

* **Border Radius:** Kartu `rounded-2xl` (`16px`), tombol & input `rounded-xl` (`12px`), badge/chip `rounded-full`.
* **Bayangan (*Shadow*):** Sangat halus di Light Mode (`shadow-xs` + `border`), dan **tanpa shadow** di Dark Mode (cukup gunakan perbedaan elevasi warna background + `1px border`).
* **Loading State:** Gunakan *Skeleton shimmer* sesuai bentuk kartu (hindari spinner berputar penuh di tengah layar).
* **Empty State:** Tampilkan pesan ramah + 1 tombol aksi jelas (misal: *"Belum ada transaksi bulan ini. Yuk catat pengeluaran pertamamu!"*).
* **Animasi:** Transisi cepat dan sopan (`duration-150` sampai `duration-200`) untuk perpindahan tab, *progress bar*, dan *hide/show* saldo.
