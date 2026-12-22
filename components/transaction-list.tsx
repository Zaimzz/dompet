"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Trash2,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
} from "lucide-react";
import { formatRupiah, formatTransactionDate } from "@/lib/format";
import { deleteTransaction } from "@/app/actions/transactions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export interface TransactionItem {
  id: string;
  type: "expense" | "income" | "transfer";
  amount: number;
  note: string;
  transaction_date: string;
  wallet_name: string;
  to_wallet_name?: string | null;
  category_name: string | null;
}

export function TransactionList({
  items,
  todayIso,
  initialLimit = 5,
}: {
  items: TransactionItem[];
  todayIso: string;
  initialLimit?: number;
}) {
  const [visibleCount, setVisibleCount] = useState(initialLimit);
  const [isPending, startTransition] = useTransition();

  if (items.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="py-10 text-center space-y-1">
          <p className="text-sm font-medium text-foreground">
            Belum ada transaksi
          </p>
          <p className="text-xs text-muted-foreground">
            Coba ketik <span className="font-mono">kopi 25rb gopay</span> di
            kotak Quick Input di atas.
          </p>
        </CardContent>
      </Card>
    );
  }

  const visibleItems = items.slice(0, visibleCount);
  const remainingCount = Math.max(0, items.length - visibleItems.length);

  // Kelompokkan berdasarkan tanggal
  const groups = visibleItems.reduce<Record<string, TransactionItem[]>>(
    (acc, tx) => {
      const key = tx.transaction_date;
      if (!acc[key]) acc[key] = [];
      acc[key].push(tx);
      return acc;
    },
    {}
  );

  function handleDelete(id: string) {
    startTransition(async () => {
      await deleteTransaction(id);
    });
  }

  return (
    <div className="space-y-4">
      {Object.entries(groups).map(([date, txs]) => (
        <div key={date} className="space-y-2">
          <h3 className="text-xs font-medium text-muted-foreground px-1">
            {formatTransactionDate(date, todayIso)}
          </h3>
          <Card>
            <CardContent className="p-0 divide-y divide-border">
              {txs.map((tx) => {
                const isIncome = tx.type === "income";
                const isTransfer = tx.type === "transfer";
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${
                          isIncome
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : isTransfer
                              ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                              : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {isIncome ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : isTransfer ? (
                          <ArrowLeftRight className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {tx.note || tx.category_name || "Transaksi"}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-xs text-muted-foreground">
                            {isTransfer && tx.to_wallet_name
                              ? `${tx.wallet_name} → ${tx.to_wallet_name}`
                              : tx.wallet_name}
                          </span>
                          {!isTransfer && tx.category_name && (
                            <>
                              <span className="text-muted-foreground/50">·</span>
                              <Badge
                                variant="secondary"
                                className="text-[10px] px-1.5 py-0 font-normal"
                              >
                                {tx.category_name}
                              </Badge>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-sm font-semibold tabular-nums ${
                          isIncome
                            ? "text-emerald-600 dark:text-emerald-400"
                            : isTransfer
                              ? "text-blue-600 dark:text-blue-400"
                              : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {isIncome
                          ? formatRupiah(tx.amount, true)
                          : isTransfer
                            ? formatRupiah(tx.amount)
                            : formatRupiah(-tx.amount)}
                      </span>

                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={isPending}
                        onClick={() => handleDelete(tx.id)}
                        aria-label="Hapus transaksi"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      ))}

      {(remainingCount > 0 || items.length > initialLimit) && (
        <div className="flex items-center justify-between gap-2 pt-1">
          {remainingCount > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setVisibleCount((c) => c + 5)}
              className="text-xs h-8"
            >
              <ChevronDown className="h-3.5 w-3.5 mr-1" />
              Tampilkan lebih banyak ({remainingCount} lagi)
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setVisibleCount(initialLimit)}
              className="text-xs h-8 text-muted-foreground"
            >
              Ringkas daftar
            </Button>
          )}

          <Link
            href="/transactions"
            className="text-xs font-medium text-primary hover:underline underline-offset-4"
          >
            Lihat semua →
          </Link>
        </div>
      )}
    </div>
  );
}
