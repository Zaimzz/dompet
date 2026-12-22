export interface RawNotificationPayload {
  app?: string;
  title?: string;
  body?: string;
}

export interface ParsedNotification {
  shouldRecord: boolean;
  ignoreReason?: string;
  type: "expense" | "income";
  amount: number | null;
  walletHint: string | null;
  categoryHint: string | null;
  note: string;
}

const IGNORE_PATTERNS = [
  /\botp\b/i,
  /kode\s*(verifikasi|keamanan|rahasia|akses)/i,
  /jangan\s*berikan\s*kode/i,
  /\b(promo|diskon|cashback\s*hingga|voucher|klaim\s*sekarang|gratis\s*ongkir|flash\s*sale)\b/i,
  /\b(gosok|kartu\s*hadiah|menangkan|undian|kejutan|spesial\s*buat|yuk\s*klaim|s\.d\.|hingga\s*rp)\b/i,
];

const INCOME_PATTERNS = [
  /\b(menerima|terima|diterima)\b/i,
  /\btransfer\s*masuk\b/i,
  /\bdana\s*masuk\b/i,
  /\bsaldo\s*masuk\b/i,
  /\b(kredit|credit)\b/i,
  /\b(isi\s*saldo|top\s*up)\s*(berhasil|sukses)/i,
  /\b(refund|pengembalian\s*dana)\b/i,
  /\b(beasiswa|gaji|sedekah)\b/i,
];

const WALLET_MATCHERS: { name: string; pattern: RegExp }[] = [
  { name: "GoPay", pattern: /\b(gopay|gojek|go-pay)\b/i },
  { name: "Dana", pattern: /\b(dana|id\.dana)\b/i },
  { name: "ShopeePay", pattern: /\b(shopeepay|shopee)\b/i },
  { name: "BCA", pattern: /\b(bca|mybca|bcamobile|klikbca)\b/i },
  { name: "BTN", pattern: /\b(btn|bale\s*by\s*btn|btn\s*mobile)\b/i },
  { name: "Cash", pattern: /\b(cash|tunai)\b/i },
];

const CATEGORY_MATCHERS: {
  name: string;
  type: "expense" | "income";
  pattern: RegExp;
}[] = [
  {
    name: "Makan & Minum",
    type: "expense",
    pattern:
      /\b(kopi|coffee|cafe|kafe|starbucks|kenangan|janji\s*jiwa|fore|warteg|bakso|mie|ayam|nasi|resto|restaurant|makan|minum|gofood|shopeefood|grabfood|mcd|kfc|mixue|chatime|hokben)\b/i,
  },
  {
    name: "Transport",
    type: "expense",
    pattern:
      /\b(pertamina|spbu|bensin|shell|gojek|goride|gocar|grab|maxim|parkir|tol|kai|kereta|mrt|transjakarta|bus)\b/i,
  },
  {
    name: "Belanja",
    type: "expense",
    pattern:
      /\b(indomaret|alfamart|alfamidi|superindo|hypermart|tokopedia|shopee|lazada|blibli|uniqlo|supermarket|minimarket|mart)\b/i,
  },
  {
    name: "Tagihan & Rutin",
    type: "expense",
    pattern:
      /\b(pln|listrik|pdam|indihome|biznet|telkomsel|indosat|xl|tri|pulsa|paket\s*data|kuota|spotify|netflix|icloud|chatgpt|openai|claude|anthropic|google\s*one|kos)\b/i,
  },
  {
    name: "Hiburan",
    type: "expense",
    pattern:
      /\b(xxi|cgv|cinepolis|bioskop|steam|mobile\s*legends|valorant|codashop|unipin|game|top\s*up\s*game)\b/i,
  },
  {
    name: "Beasiswa",
    type: "income",
    pattern: /\b(beasiswa|kip|stipend|lpdp)\b/i,
  },
  {
    name: "Gaji",
    type: "income",
    pattern: /\b(gaji|payroll|salary|honor)\b/i,
  },
  {
    name: "Sedekah",
    type: "income",
    pattern: /\b(sedekah|hadiah|ibu|ayah|orang\s*tua|pemberian)\b/i,
  },
];

export function extractRupiahFromText(text: string): number | null {
  // 1. Format eksplisit Rp / IDR: "Rp 25.000", "Rp25.000,00", "IDR 1.500.000", "Rp 25,000"
  const rpMatch = text.match(
    /(?:rp\.?|idr)\s*(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{2})?/i
  );
  if (rpMatch) {
    const rawDigits = rpMatch[1].replace(/[.,]/g, "");
    const value = parseInt(rawDigits, 10);
    if (Number.isFinite(value) && value > 0) return value;
  }

  // 2. Format singkat Indonesia: "25rb", "50k", "1.5jt"
  const shortMatch = text.match(/\b(\d+(?:[.,]\d+)?)\s*(rb|k|jt)\b/i);
  if (shortMatch) {
    const num = parseFloat(shortMatch[1].replace(",", "."));
    const unit = shortMatch[2].toLowerCase();
    const mult = unit === "jt" ? 1_000_000 : 1_000;
    const value = Math.round(num * mult);
    if (Number.isFinite(value) && value > 0) return value;
  }

  // 3. Fallback angka bertitik ribuan: "125.000"
  const dottedMatch = text.match(/\b(\d{1,3}(?:\.\d{3})+)\b/);
  if (dottedMatch) {
    const value = parseInt(dottedMatch[1].replace(/\./g, ""), 10);
    if (Number.isFinite(value) && value > 0) return value;
  }

  return null;
}

function extractMerchantNote(title: string, body: string): string {
  // Pola umum notifikasi Indonesia: "ke Kopi Kenangan berhasil", "di Alfamart berhasil", "dari BUDI SANTOSO"
  const merchantMatch = body.match(
    /\b(?:ke|di|pada|merchant|dari)\s+([A-Za-z0-9][A-Za-z0-9\s.&'-]{1,40}?)(?=\s+(?:berhasil|sukses|sebesar|senilai|telah|pada|dengan|menggunakan|via|rp\.?|idr)|[.,!]|$)/i
  );
  if (merchantMatch && merchantMatch[1]) {
    return merchantMatch[1].trim();
  }

  const cleanTitle = title.trim();
  if (cleanTitle && cleanTitle.length <= 60) {
    return cleanTitle;
  }

  return body.trim().slice(0, 60) || "Transaksi Otomatis";
}

export function parseBankNotification(
  payload: RawNotificationPayload
): ParsedNotification {
  const app = (payload.app ?? "").trim();
  const title = (payload.title ?? "").trim();
  const body = (payload.body ?? "").trim();
  const combined = `${app} ${title} ${body}`.trim();

  if (!combined) {
    return {
      shouldRecord: false,
      ignoreReason: "Notifikasi kosong",
      type: "expense",
      amount: null,
      walletHint: null,
      categoryHint: null,
      note: "",
    };
  }

  // Abaikan notifikasi OTP / Promo
  for (const pattern of IGNORE_PATTERNS) {
    if (pattern.test(combined)) {
      return {
        shouldRecord: false,
        ignoreReason: "Terdeteksi sebagai OTP atau promo",
        type: "expense",
        amount: null,
        walletHint: null,
        categoryHint: null,
        note: title || body.slice(0, 50),
      };
    }
  }

  const amount = extractRupiahFromText(`${title} ${body}`);
  if (!amount) {
    return {
      shouldRecord: false,
      ignoreReason: "Tidak ditemukan nominal Rupiah pada notifikasi",
      type: "expense",
      amount: null,
      walletHint: null,
      categoryHint: null,
      note: title || body.slice(0, 50),
    };
  }

  const type: "expense" | "income" = INCOME_PATTERNS.some((p) =>
    p.test(`${title} ${body}`)
  )
    ? "income"
    : "expense";

  const walletHint =
    WALLET_MATCHERS.find((w) => w.pattern.test(combined))?.name ?? null;

  const categoryHint =
    CATEGORY_MATCHERS.find(
      (c) => c.type === type && c.pattern.test(`${title} ${body}`)
    )?.name ?? (type === "expense" ? "Lainnya" : "Sedekah");

  const note = extractMerchantNote(title, body);

  return {
    shouldRecord: true,
    type,
    amount,
    walletHint,
    categoryHint,
    note,
  };
}
