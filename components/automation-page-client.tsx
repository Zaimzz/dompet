"use client";

import { useEffect, useState, useTransition } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Play,
  RefreshCw,
  Smartphone,
  Trash2,
  Zap,
} from "lucide-react";
import { formatRupiah } from "@/lib/format";
import {
  clearWebhookLogs,
  generateApiToken,
  revokeApiToken,
  simulateNotificationWebhook,
} from "@/app/actions/automation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export interface WebhookLogItem {
  id: string;
  appName: string;
  rawTitle: string;
  rawBody: string;
  status: string;
  message: string;
  parsedAmount: number | null;
  parsedType: string | null;
  createdAt: string;
}

interface AutomationPageClientProps {
  tokenPrefix: string | null;
  logs: WebhookLogItem[];
  tablesMissing: boolean;
}

const SAMPLE_NOTIFICATIONS = [
  {
    label: "QRIS GoPay",
    app: "GoPay",
    title: "Pembayaran Berhasil",
    body: "Pembayaran QRIS sebesar Rp25.000 ke Kopi Kenangan berhasil.",
  },
  {
    label: "Transfer Masuk myBCA",
    app: "myBCA",
    title: "Transfer Masuk",
    body: "Transfer masuk sebesar Rp 500.000,00 dari IBU berhasil.",
  },
  {
    label: "Belanja ShopeePay",
    app: "ShopeePay",
    title: "Transaksi Berhasil",
    body: "Pembayaran ShopeePay Rp 47.500 di Indomaret berhasil.",
  },
  {
    label: "Promo / OTP (Abaikan)",
    app: "DANA",
    title: "Kode OTP",
    body: "Jangan berikan kode verifikasi 123456 kepada siapa pun.",
  },
];

export function AutomationPageClient({
  tokenPrefix,
  logs,
  tablesMissing,
}: AutomationPageClientProps) {
  const [origin, setOrigin] = useState("https://domain-vercel-kamu.vercel.app");
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);

  // Simulator state
  const [simApp, setSimApp] = useState(SAMPLE_NOTIFICATIONS[0].app);
  const [simTitle, setSimTitle] = useState(SAMPLE_NOTIFICATIONS[0].title);
  const [simBody, setSimBody] = useState(SAMPLE_NOTIFICATIONS[0].body);
  const [simFeedback, setSimFeedback] = useState<{
    status: string;
    message: string;
  } | null>(null);
  const [visibleLogCount, setVisibleLogCount] = useState(5);

  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  if (tablesMissing) {
    return (
      <Card className="border-amber-500/40 bg-amber-500/5">
        <CardContent className="p-5 space-y-2">
          <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">
            Tabel Automasi belum dibuat di Supabase
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Jalankan SQL untuk tabel `user_api_tokens`, `webhook_logs`, dan
            fungsi `process_notification_webhook` di{" "}
            <strong>Supabase SQL Editor</strong> terlebih dahulu, lalu refresh
            halaman ini.
          </p>
        </CardContent>
      </Card>
    );
  }

  const webhookUrl = `${origin}/api/webhooks/notification`;
  const macroPayload = `{"app":"[not_app_name]","title":"[not_title]","body":"[notification]"}`;

  async function copyText(key: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1800);
  }

  function handleGenerateToken() {
    setTokenError(null);
    startTransition(async () => {
      const res = await generateApiToken();
      if ("error" in res && res.error) {
        setTokenError(res.error);
        return;
      }
      if ("token" in res && res.token) {
        setFreshToken(res.token);
      }
    });
  }

  function handleRevokeToken() {
    setTokenError(null);
    startTransition(async () => {
      const res = await revokeApiToken();
      if (res?.error) {
        setTokenError(res.error);
        return;
      }
      setFreshToken(null);
    });
  }

  function handleSimulate(e: React.FormEvent) {
    e.preventDefault();
    setSimFeedback(null);
    startTransition(async () => {
      const res = await simulateNotificationWebhook({
        app: simApp,
        title: simTitle,
        body: simBody,
      });
      if ("error" in res && res.error) {
        setSimFeedback({ status: "error", message: res.error });
        return;
      }
      if ("status" in res && res.status) {
        setSimFeedback({
          status: res.status,
          message: res.message ?? "Selesai",
        });
      }
    });
  }

  function handleClearLogs() {
    startTransition(async () => {
      await clearWebhookLogs();
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <Zap className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-bold tracking-tight">
            Automasi Notifikasi HP
          </h1>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Catat transaksi QRIS & transfer bank secara otomatis dalam 2 detik
          dari notifikasi HP kamu.
        </p>
      </div>

      {/* Kartu 1: Endpoint & API Token */}
      <Card className="border-border/80">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold">
                Webhook URL & Token Rahasia
              </h2>
            </div>
            {tokenPrefix && (
              <Badge
                variant="secondary"
                className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[11px]"
              >
                Aktif ({tokenPrefix})
              </Badge>
            )}
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-muted-foreground block">
              URL Endpoint (POST)
            </span>
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={webhookUrl}
                className="h-9 text-xs font-mono"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => copyText("url", webhookUrl)}
                className="h-9 shrink-0 text-xs"
              >
                {copiedField === "url" ? (
                  <Check className="h-3.5 w-3.5 mr-1" />
                ) : (
                  <Copy className="h-3.5 w-3.5 mr-1" />
                )}
                Salin
              </Button>
            </div>
          </div>

          {freshToken && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Salin token ini sekarang — hanya ditampilkan 1 kali!
              </p>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={freshToken}
                  className="h-9 text-xs font-mono"
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => copyText("token", freshToken)}
                  className="h-9 shrink-0 text-xs"
                >
                  {copiedField === "token" ? (
                    <Check className="h-3.5 w-3.5 mr-1" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 mr-1" />
                  )}
                  Salin
                </Button>
              </div>
            </div>
          )}

          {tokenError && (
            <p className="text-xs text-destructive">{tokenError}</p>
          )}

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              size="sm"
              disabled={isPending}
              onClick={handleGenerateToken}
              className="text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              {tokenPrefix ? "Buat Ulang Token" : "Generate API Token"}
            </Button>

            {tokenPrefix && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={handleRevokeToken}
                className="text-xs text-destructive hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Cabut Token
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Kartu 2: Panduan MacroDroid (Android) */}
      <Card className="border-border/80">
        <CardContent className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">
              Cara Pasang di HP Android (MacroDroid — Gratis)
            </h2>
          </div>

          <ol className="text-xs text-muted-foreground space-y-2 list-decimal list-inside leading-relaxed">
            <li>
              Install <strong>MacroDroid</strong> dari Play Store, lalu klik{" "}
              <strong>Add Macro</strong>.
            </li>
            <li>
              <strong>Trigger:</strong> Pilih{" "}
              <em>Device Events → Notification → Notification Received</em> →
              centang aplikasi <strong>GoPay, DANA, myBCA, Shopee, BTN</strong>.
            </li>
            <li>
              <strong>Action:</strong> Pilih{" "}
              <em>Web Interactions → HTTP Request</em> → Method{" "}
              <strong>POST</strong> → tempel <strong>URL Endpoint</strong> di
              atas.
            </li>
            <li>
              Di tab <strong>Header Params</strong>, tambah header:
              <div className="mt-1 rounded-md bg-muted/60 px-2.5 py-1.5 font-mono text-[11px] text-foreground">
                Authorization : Bearer &lt;TEMPEL_TOKEN_KAMU&gt;
              </div>
            </li>
            <li>
              Di tab <strong>Content Body</strong>, pilih{" "}
              <strong>application/json</strong> lalu isi:
              <div className="mt-1 flex items-center gap-2">
                <code className="flex-1 rounded-md bg-muted/60 px-2.5 py-1.5 font-mono text-[11px] text-foreground overflow-x-auto">
                  {macroPayload}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => copyText("payload", macroPayload)}
                  className="h-8 shrink-0 text-xs"
                >
                  {copiedField === "payload" ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </Button>
              </div>
            </li>
          </ol>
        </CardContent>
      </Card>

      {/* Kartu 3: Simulator Tes Notifikasi */}
      <Card className="border-border/80">
        <CardContent className="p-5 space-y-3.5">
          <div>
            <h2 className="text-sm font-semibold">
              Simulator Tes Notifikasi
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Uji langsung bagaimana sistem membaca teks notifikasi bank/e-wallet
              dan mencatatnya ke akunmu.
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {SAMPLE_NOTIFICATIONS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  setSimApp(s.app);
                  setSimTitle(s.title);
                  setSimBody(s.body);
                  setSimFeedback(null);
                }}
                className="text-[11px] px-2.5 py-1 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-foreground/40 transition-colors"
              >
                {s.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSimulate} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Input
                value={simApp}
                onChange={(e) => setSimApp(e.target.value)}
                placeholder="Nama aplikasi (GoPay, myBCA, DANA)"
                className="h-9 text-xs"
              />
              <Input
                value={simTitle}
                onChange={(e) => setSimTitle(e.target.value)}
                placeholder="Judul notifikasi"
                className="h-9 text-xs"
              />
            </div>

            <Input
              value={simBody}
              onChange={(e) => setSimBody(e.target.value)}
              placeholder="Isi teks notifikasi..."
              className="h-10 text-xs"
            />

            <Button
              type="submit"
              size="sm"
              disabled={isPending}
              className="text-xs"
            >
              <Play className="h-3.5 w-3.5 mr-1.5" />
              {isPending ? "Memproses..." : "Tes Catat Otomatis"}
            </Button>
          </form>

          {simFeedback && (
            <p
              className={`text-xs font-medium ${
                simFeedback.status === "recorded"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : simFeedback.status === "ignored"
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-destructive"
              }`}
            >
              {simFeedback.message}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Kartu 4: Log Notifikasi Masuk */}
      <Card className="border-border/80">
        <CardContent className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">
              Log Notifikasi Masuk ({logs.length})
            </h2>
            {logs.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isPending}
                onClick={handleClearLogs}
                className="h-7 text-xs text-muted-foreground hover:text-destructive"
              >
                Bersihkan
              </Button>
            )}
          </div>

          {logs.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6">
              Belum ada notifikasi yang masuk. Coba tombol{" "}
              <strong>Tes Catat Otomatis</strong> di atas!
            </p>
          ) : (
            <div className="space-y-3">
              <div className="divide-y divide-border/60 rounded-lg border border-border/60">
                {logs.slice(0, visibleLogCount).map((log) => {
                const badgeClass =
                  log.status === "recorded"
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : log.status === "duplicate"
                      ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                      : log.status === "ignored"
                        ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        : "bg-rose-500/10 text-rose-600 dark:text-rose-400";

                const statusLabel =
                  log.status === "recorded"
                    ? "Tercatat"
                    : log.status === "duplicate"
                      ? "Duplikat"
                      : log.status === "ignored"
                        ? "Diabaikan"
                        : "Gagal";

                return (
                  <div key={log.id} className="p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold">{log.appName}</span>
                        <Badge
                          variant="secondary"
                          className={`text-[10px] px-1.5 py-0 ${badgeClass}`}
                        >
                          {statusLabel}
                        </Badge>
                      </div>
                      {log.parsedAmount && (
                        <span className="font-semibold tabular-nums">
                          {formatRupiah(log.parsedAmount)}
                        </span>
                      )}
                    </div>
                    <p className="text-muted-foreground line-clamp-2">
                      {log.rawBody || log.rawTitle}
                    </p>
                    <p className="text-[11px] text-muted-foreground/80">
                      {log.message}
                    </p>
                  </div>
                );
              })}
              </div>

              {logs.length > visibleLogCount && (
                <div className="flex justify-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setVisibleLogCount((c) => c + 10)}
                    className="text-xs h-8"
                  >
                    Tampilkan lebih banyak ({logs.length - visibleLogCount} log
                    lagi)
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
