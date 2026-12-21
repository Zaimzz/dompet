"use client";

import { useState, useTransition } from "react";
import { BellRing, Check } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { markSubscriptionPaid } from "@/app/actions/subscriptions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export interface DueSubscriptionReminder {
  id: string;
  name: string;
  amount: number;
  dueDay: number;
  daysUntilDue: number;
  walletName: string;
}

export function SubscriptionReminder({
  items,
}: {
  items: DueSubscriptionReminder[];
}) {
  const [payingId, setPayingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (items.length === 0) return null;

  function handlePay(id: string) {
    setPayingId(id);
    setError(null);
    startTransition(async () => {
      const res = await markSubscriptionPaid(id);
      if (res?.error) {
        setError(res.error);
      }
      setPayingId(null);
    });
  }

  return (
    <Card className="border-amber-500/30 bg-amber-500/5">
      <CardContent className="p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
          <BellRing className="h-4 w-4 shrink-0" />
          <span className="text-xs font-semibold">
            Pengingat Tagihan Rutin ({items.length})
          </span>
        </div>

        <div className="space-y-2">
          {items.map((item) => {
            const dueLabel =
              item.daysUntilDue < 0
                ? `Terlewat ${Math.abs(item.daysUntilDue)} hari (tgl ${item.dueDay})`
                : item.daysUntilDue === 0
                  ? "Jatuh tempo hari ini"
                  : item.daysUntilDue === 1
                    ? "Jatuh tempo besok"
                    : `Jatuh tempo ${item.daysUntilDue} hari lagi`;

            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-lg bg-background/80 border border-border/60 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">
                    {item.name}{" "}
                    <span className="tabular-nums font-semibold">
                      {formatRupiah(item.amount)}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {dueLabel} · {item.walletName}
                  </p>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  disabled={isPending && payingId === item.id}
                  onClick={() => handlePay(item.id)}
                  className="shrink-0 h-8 text-xs"
                >
                  <Check className="h-3.5 w-3.5 mr-1" />
                  {isPending && payingId === item.id ? "Mencatat..." : "Bayar"}
                </Button>
              </div>
            );
          })}
        </div>

        {error && <p className="text-xs text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
