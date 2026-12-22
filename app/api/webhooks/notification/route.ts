import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { parseBankNotification } from "@/lib/notification-parser";
import { toLocalIsoDate } from "@/lib/format";

function extractToken(request: NextRequest): string | null {
  const auth = request.headers.get("authorization");
  if (auth && auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const custom = request.headers.get("x-dompet-token");
  if (custom) return custom.trim();
  return null;
}

export async function POST(request: NextRequest) {
  const rawToken = extractToken(request);
  if (!rawToken) {
    return NextResponse.json(
      { ok: false, error: "Missing Authorization Bearer token" },
      { status: 401 }
    );
  }

  let bodyJson: { app?: string; title?: string; body?: string; text?: string } =
    {};
  const rawText = await request.text();

  if (!rawText.trim()) {
    return NextResponse.json(
      { ok: false, error: "Empty request body" },
      { status: 400 }
    );
  }

  try {
    bodyJson = JSON.parse(rawText);
  } catch {
    // MacroDroid sering mengirim teks notifikasi multi-baris (\n) tanpa escape
    try {
      const sanitized = rawText.replace(/\r?\n/g, " ").replace(/\t/g, " ");
      bodyJson = JSON.parse(sanitized);
    } catch {
      // Fallback terakhir: perlakukan seluruh payload sebagai body teks biasa
      bodyJson = { body: rawText };
    }
  }

  const app = String(bodyJson.app ?? "").trim();
  const title = String(bodyJson.title ?? "").trim();
  const body = String(bodyJson.body ?? bodyJson.text ?? "").trim();

  const parsed = parseBankNotification({ app, title, body });
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

  // 5-menit bucket untuk anti-duplikat (idempotency)
  const fiveMinBucket = Math.floor(Date.now() / (5 * 60 * 1000));
  const dedupeKey = crypto
    .createHash("sha256")
    .update(
      `${parsed.walletHint ?? ""}|${parsed.type}|${parsed.amount ?? 0}|${parsed.note.toLowerCase()}|${fiveMinBucket}`
    )
    .digest("hex");

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!
  );

  const { data, error } = await supabase.rpc("process_notification_webhook", {
    p_token_hash: tokenHash,
    p_app_name: app || "Unknown",
    p_title: title,
    p_body: body,
    p_should_record: parsed.shouldRecord,
    p_ignore_reason: parsed.ignoreReason ?? null,
    p_tx_type: parsed.type,
    p_amount: parsed.amount,
    p_wallet_hint: parsed.walletHint,
    p_category_hint: parsed.categoryHint,
    p_note: parsed.note,
    p_tx_date: toLocalIsoDate(new Date()),
    p_dedupe_key: dedupeKey,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, error: error.message },
      { status: 500 }
    );
  }

  const result = (data ?? {}) as {
    status?: string;
    message?: string;
    transaction_id?: string | null;
  };

  if (result.status === "unauthorized") {
    return NextResponse.json(
      { ok: false, error: "Token tidak valid atau sudah dicabut" },
      { status: 401 }
    );
  }

  return NextResponse.json({
    ok: true,
    status: result.status ?? "recorded",
    message: result.message ?? "Diproses",
    transaction_id: result.transaction_id ?? null,
    parsed,
  });
}
