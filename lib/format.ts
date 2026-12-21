export const NOMINAL_PRESETS = [
  50_000, 100_000, 150_000, 200_000, 250_000, 500_000, 750_000, 1_000_000,
  1_500_000, 2_000_000, 2_500_000, 3_000_000,
];

export function formatRupiah(amount: number, showSign = false): string {
  const isNegative = amount < 0;
  const abs = Math.abs(Math.round(amount));
  const formatted = new Intl.NumberFormat("id-ID").format(abs);

  if (isNegative) return `-Rp ${formatted}`;
  if (showSign && amount > 0) return `+Rp ${formatted}`;
  return `Rp ${formatted}`;
}

export function formatDigitsInput(raw: string): string {
  const isNegative = raw.trim().startsWith("-");
  const digits = raw.replace(/\D/g, "");
  if (!digits) return isNegative ? "-" : "";

  const formatted = new Intl.NumberFormat("id-ID").format(Number(digits));
  return isNegative ? `-${formatted}` : formatted;
}

export function formatTransactionDate(
  dateStr: string,
  todayIso?: string
): string {
  const refIso = todayIso ?? toLocalIsoDate(new Date());
  const [refYear, refMonth, refDay] = refIso.split("-").map(Number);

  const yesterday = new Date(refYear, refMonth - 1, refDay - 1);
  const yesterdayIso = toLocalIsoDate(yesterday);

  if (dateStr === refIso) return "Hari ini";
  if (dateStr === yesterdayIso) return "Kemarin";

  const [year, month, day] = dateStr.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === refYear ? undefined : "numeric",
  }).format(date);
}

export function toLocalIsoDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const FULL_MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function formatFullDateId(iso: string): string {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const [year, month, day] = parts;
  const monthName = FULL_MONTH_NAMES_ID[month - 1];
  if (!monthName) return iso;
  return `${day} ${monthName} ${year}`;
}
