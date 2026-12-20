import { describe, it, expect } from "vitest";
import {
    parseQuickInput,
    type ParserWallet,
    type ParserCategory,
} from "../quick-parser";

const mockWallets: ParserWallet[] = [
    { id: "w-cash", name: "Cash" },
    { id: "w-bca", name: "BCA" },
    { id: "w-gopay", name: "GoPay" },
];

const mockCategories: ParserCategory[] = [
    {
        id: "c-makan",
        name: "Makan & Minum",
        type: "expense",
        keywords: ["kopi", "makan", "jajan", "bakso"],
    },
    {
        id: "c-transport",
        name: "Transport",
        type: "expense",
        keywords: ["bensin", "gojek", "grab", "parkir"],
    },
    {
        id: "c-ai",
        name: "Langganan AI",
        type: "expense",
        keywords: ["chatgpt", "claude", "gemini", "ai"],
    },
    {
        id: "c-gaji",
        name: "Gaji",
        type: "income",
        keywords: ["gaji", "bonus", "freelance"],
    },
];

describe("parseQuickInput", () => {
    it("1. mem-parse pengeluaran lengkap dengan format 'rb' dan dompet", () => {
        const result = parseQuickInput(
            "kopi 25rb gopay",
            mockWallets,
            mockCategories
        );

        expect(result).toEqual({
            type: "expense",
            amount: 25000,
            walletId: "w-gopay",
            categoryId: "c-makan",
            note: "kopi",
        });
    });

    it("2. mem-parse pemasukan dengan awalan '+' dan format 'jt'", () => {
        const result = parseQuickInput(
            "+gaji 7.5jt bca",
            mockWallets,
            mockCategories
        );

        expect(result).toEqual({
            type: "income",
            amount: 7500000,
            walletId: "w-bca",
            categoryId: "c-gaji",
            note: "gaji",
        });
    });

    it("3. mem-parse nominal 'k' tanpa nama dompet (walletId: null)", () => {
        const result = parseQuickInput("bensin 50k", mockWallets, mockCategories);

        expect(result).toEqual({
            type: "expense",
            amount: 50000,
            walletId: null,
            categoryId: "c-transport",
            note: "bensin",
        });
    });

    it("4. mem-parse nominal bertitik ribuan dan kategori Langganan AI", () => {
        const result = parseQuickInput(
            "langganan chatgpt 320.000",
            mockWallets,
            mockCategories
        );

        expect(result).toEqual({
            type: "expense",
            amount: 320000,
            walletId: null,
            categoryId: "c-ai",
            note: "langganan chatgpt",
        });
    });

    it("5. aman saat teks tidak mengandung angka (amount: null, bukan NaN)", () => {
        const result = parseQuickInput(
            "cuma teks tanpa angka",
            mockWallets,
            mockCategories
        );

        expect(result).toEqual({
            type: "expense",
            amount: null,
            walletId: null,
            categoryId: null,
            note: "cuma teks tanpa angka",
        });
    });
});