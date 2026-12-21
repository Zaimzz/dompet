"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Eye, EyeOff } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface HeroBalanceCardProps {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
}

export function HeroBalanceCard({
  totalBalance,
  monthlyIncome,
  monthlyExpense,
}: HeroBalanceCardProps) {
  const [hidden, setHidden] = useState(false);

  const mask = (value: number) => (hidden ? "Rp •••••••" : formatRupiah(value));

  return (
    <Card className="border-border/80">
      <CardContent className="p-5 space-y-4">
        <div>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">
              Total Saldo Bersih
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setHidden((prev) => !prev)}
              aria-label={hidden ? "Tampilkan saldo" : "Sembunyikan saldo"}
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
            >
              {hidden ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
          <p className="text-3xl font-bold tracking-tight tabular-nums mt-0.5">
            {mask(totalBalance)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-border/60">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">
                Masuk bulan ini
              </p>
              <p className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
                {mask(monthlyIncome)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <ArrowUpRight className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">
                Keluar bulan ini
              </p>
              <p className="text-sm font-semibold tabular-nums text-rose-600 dark:text-rose-400 truncate">
                {mask(monthlyExpense)}
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
