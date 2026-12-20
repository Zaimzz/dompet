"use client";

import { useMemo, useState, useTransition } from "react";
import { ArrowDownLeft, ArrowUpRight, CornerDownLeft, Sparkles } from "lucide-react";
import {
  parseQuickInput,
  type ParserCategory,
  type ParserWallet,
} from "@/lib/quick-parser";
import { formatRupiah } from "@/lib/format";
import { createTransaction } from "@/app/actions/transactions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

interface QuickInputBarProps {
  wallets: ParserWallet[];
  categories: ParserCategory[];
}

export function QuickInputBar({ wallets, categories }: QuickInputBarProps) {
  const [text, setText] = useState("");
  const [txType, setTxType] = useState<"expense" | "income">("expense");
  const [manualWalletId, setManualWalletId] = useState<string | null>(null);
  const [manualCategoryId, setManualCategoryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const parsed = useMemo(() => {
    const trimmed = text.trim();
    const inputForParser =
      txType === "income" && trimmed.length > 0 && !trimmed.startsWith("+")
        ? `+${trimmed}`
        : text;
    return parseQuickInput(inputForParser, wallets, categories);
  }, [text, txType, wallets, categories]);

  const effectiveType = parsed.type;
  const effectiveWalletId =
    manualWalletId ?? parsed.walletId ?? wallets[0]?.id ?? null;

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.type === effectiveType),
    [categories, effectiveType]
  );

  // Pastikan manualCategoryId hanya berlaku jika sesuai tipe (expense/income)
  const validManualCategoryId = visibleCategories.some(
    (c) => c.id === manualCategoryId
  )
    ? manualCategoryId
    : null;

  const effectiveCategoryId = validManualCategoryId ?? parsed.categoryId ?? null;

  const selectedWallet = wallets.find((w) => w.id === effectiveWalletId);
  const selectedCategory = visibleCategories.find(
    (c) => c.id === effectiveCategoryId
  );

  const canSubmit = Boolean(parsed.amount && effectiveWalletId && !isPending);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!parsed.amount) {
      setError(
        txType === "income"
          ? "Masukkan nominal dulu, misal: gaji 7.5jt bca"
          : "Masukkan nominal dulu, misal: kopi 25rb gopay"
      );
      return;
    }
    if (!effectiveWalletId) {
      setError("Belum ada dompet yang tersedia.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await createTransaction({
        type: effectiveType,
        amount: parsed.amount!,
        walletId: effectiveWalletId,
        categoryId: effectiveCategoryId,
        note: parsed.note || (selectedCategory?.name ?? "Transaksi"),
      });

      if (res?.error) {
        setError(res.error);
        return;
      }

      setText("");
      setManualWalletId(null);
      setManualCategoryId(null);
    });
  }

  return (
    <Card className="border-border/80 shadow-xs">
      <CardContent className="p-4 space-y-3">
        {/* Toggle Pengeluaran / Pemasukan */}
        <div className="inline-flex items-center rounded-lg bg-muted p-1">
          <button
            type="button"
            onClick={() => {
              setTxType("expense");
              setManualCategoryId(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              txType === "expense"
                ? "bg-background text-rose-600 dark:text-rose-400 shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            Pengeluaran
          </button>
          <button
            type="button"
            onClick={() => {
              setTxType("income");
              setManualCategoryId(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              txType === "income"
                ? "bg-background text-emerald-600 dark:text-emerald-400 shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ArrowDownLeft className="h-3.5 w-3.5" />
            Pemasukan
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Sparkles className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                txType === "income"
                  ? 'Ketik cepat: "gaji 7.5jt bca" atau "bonus 500rb"'
                  : 'Ketik cepat: "kopi 25rb gopay" atau "bensin 50k"'
              }
              className="pl-9 h-11 text-sm"
              disabled={isPending}
              autoComplete="off"
            />
          </div>
          <Button
            type="submit"
            disabled={!canSubmit}
            className="h-11 px-4 shrink-0"
          >
            {isPending ? (
              "Menyimpan..."
            ) : (
              <>
                Simpan
                <CornerDownLeft className="ml-1.5 h-3.5 w-3.5" />
              </>
            )}
          </Button>
        </form>

        {/* Live Preview Chips */}
        {text.trim().length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs pt-0.5">
            <Badge
              variant="secondary"
              className={
                effectiveType === "income"
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
              }
            >
              {effectiveType === "income" ? (
                <ArrowDownLeft className="mr-1 h-3 w-3" />
              ) : (
                <ArrowUpRight className="mr-1 h-3 w-3" />
              )}
              {effectiveType === "income" ? "Pemasukan" : "Pengeluaran"}
            </Badge>

            <Badge variant="outline" className="tabular-nums font-semibold">
              {parsed.amount ? formatRupiah(parsed.amount) : "Nominal ?"}
            </Badge>

            {selectedWallet && (
              <Badge variant="secondary">Dompet: {selectedWallet.name}</Badge>
            )}

            {selectedCategory && (
              <Badge variant="secondary">{selectedCategory.name}</Badge>
            )}

            {parsed.note && (
              <span className="text-muted-foreground truncate max-w-[200px]">
                Catatan: &ldquo;{parsed.note}&rdquo;
              </span>
            )}
          </div>
        )}

        {/* Pilihan cepat Dompet & Kategori */}
        <div className="space-y-2 pt-0.5">
          {wallets.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-muted-foreground mr-1">Dompet:</span>
              {wallets.map((w) => {
                const active = w.id === effectiveWalletId;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setManualWalletId(w.id)}
                    className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                      active
                        ? "bg-foreground text-background border-foreground font-medium"
                        : "bg-transparent text-muted-foreground border-border hover:text-foreground"
                    }`}
                  >
                    {w.name}
                  </button>
                );
              })}
            </div>
          )}

          {visibleCategories.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-muted-foreground mr-1">
                Kategori:
              </span>
              {visibleCategories.map((c) => {
                const active = c.id === effectiveCategoryId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setManualCategoryId(
                        validManualCategoryId === c.id ? null : c.id
                      )
                    }
                    className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                      active
                        ? "bg-foreground text-background border-foreground font-medium"
                        : "bg-transparent text-muted-foreground border-border hover:text-foreground"
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {error && <p className="text-xs text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
