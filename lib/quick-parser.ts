export interface ParserWallet {
    id: string;
    name: string;
}

export interface ParserCategory {
    id: string;
    name: string;
    type: "expense" | "income";
    keywords: string[];
}

export interface ParsedQuickInput {
    type: "expense" | "income";
    amount: number | null;
    walletId: string | null;
    categoryId: string | null;
    note: string;
}

const INCOME_KEYWORDS = ["gaji", "masuk", "bonus", "freelance", "transferan"];

function parseAmountToken(token: string): number | null {
    // Bersihkan awalan "+" atau "rp" jika ada, misal "+50k" atau "rp25rb"
    const clean = token.toLowerCase().replace(/^\+/, "").replace(/^rp/, "");

    // 1. Format ribuan: 25rb, 50k, 12.5k, 12,5rb
    const ribuMatch = clean.match(/^(\d+(?:[.,]\d+)?)(rb|k)$/);
    if (ribuMatch) {
        const value = parseFloat(ribuMatch[1].replace(",", "."));
        return Math.round(value * 1_000);
    }

    // 2. Format jutaan: 1.5jt, 7,5jt, 2jt
    const jutaMatch = clean.match(/^(\d+(?:[.,]\d+)?)jt$/);
    if (jutaMatch) {
        const value = parseFloat(jutaMatch[1].replace(",", "."));
        return Math.round(value * 1_000_000);
    }

    // 3. Format ribuan bertitik: 320.000, 1.500.000
    if (/^\d{1,3}(?:\.\d{3})+$/.test(clean)) {
        return parseInt(clean.replace(/\./g, ""), 10);
    }

    // 4. Angka polos: 25000, 50000
    if (/^\d+$/.test(clean)) {
        const value = parseInt(clean, 10);
        return value > 0 ? value : null;
    }

    return null;
}

export function parseQuickInput(
    text: string,
    wallets: ParserWallet[],
    categories: ParserCategory[]
): ParsedQuickInput {
    const trimmed = text.trim();

    // Langkah 1: Cek input kosong
    if (!trimmed) {
        return {
            type: "expense",
            amount: null,
            walletId: null,
            categoryId: null,
            note: "",
        };
    }

    const tokens = trimmed.split(/\s+/);
    const normalizedTokens = tokens.map((t) =>
        t.replace(/^\+/, "").toLowerCase()
    );

    // Langkah 2: Deteksi income vs expense
    const isIncome =
        trimmed.startsWith("+") ||
        normalizedTokens.some((t) => INCOME_KEYWORDS.includes(t));
    const type: "expense" | "income" = isIncome ? "income" : "expense";

    // Langkah 3: Cari token nominal pertama yang valid
    let amount: number | null = null;
    let amountIndex = -1;

    for (let i = 0; i < tokens.length; i++) {
        const parsed = parseAmountToken(tokens[i]);
        if (parsed !== null) {
            amount = parsed;
            amountIndex = i;
            break;
        }
    }

    // Langkah 4A: Deteksi dompet
    let walletId: string | null = null;
    let walletIndex = -1;

    for (let i = 0; i < normalizedTokens.length; i++) {
        if (i === amountIndex) continue;
        const matchedWallet = wallets.find(
            (w) => w.name.toLowerCase() === normalizedTokens[i]
        );
        if (matchedWallet) {
            walletId = matchedWallet.id;
            walletIndex = i;
            break;
        }
    }

    // Langkah 4B: Deteksi kategori (sesuai type)
    let categoryId: string | null = null;
    const typedCategories = categories.filter((c) => c.type === type);

    for (let i = 0; i < normalizedTokens.length; i++) {
        if (i === amountIndex || i === walletIndex) continue;
        const matchedCategory = typedCategories.find((c) =>
            c.keywords.some((kw) => kw.toLowerCase() === normalizedTokens[i])
        );
        if (matchedCategory) {
            categoryId = matchedCategory.id;
            break;
        }
    }

    // Langkah 5: Bersihkan note (buang token nominal & token dompet)
    const note = tokens
        .filter((_, i) => i !== amountIndex && i !== walletIndex)
        .map((t) => t.replace(/^\+/, ""))
        .filter(Boolean)
        .join(" ")
        .trim();

    return { type, amount, walletId, categoryId, note };
}