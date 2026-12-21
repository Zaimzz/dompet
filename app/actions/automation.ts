"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseBankNotification } from "@/lib/notification-parser";
import { toLocalIsoDate } from "@/lib/format";

export async function generateApiToken() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const rawToken = `dmp_${crypto.randomBytes(24).toString("hex")}`;
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const tokenPrefix = `${rawToken.slice(0, 10)}...${rawToken.slice(-4)}`;

  const { error } = await supabase.from("user_api_tokens").upsert(
    {
      user_id: user.id,
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      created_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) return { error: error.message };

  revalidatePath("/automation");
  return { token: rawToken, prefix: tokenPrefix };
}

export async function revokeApiToken() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase
    .from("user_api_tokens")
    .delete()
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/automation");
  return { success: true };
}

export async function simulateNotificationWebhook(input: {
  app: string;
  title: string;
  body: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const parsed = parseBankNotification(input);

  if (!parsed.shouldRecord || !parsed.amount) {
    await supabase.from("webhook_logs").insert({
      user_id: user.id,
      app_name: input.app || "Simulasi",
      raw_title: input.title,
      raw_body: input.body,
      status: "ignored",
      message: parsed.ignoreReason ?? "Diabaikan",
      parsed_amount: parsed.amount,
      parsed_type: parsed.type,
    });
    revalidatePath("/automation");
    return {
      status: "ignored",
      message: parsed.ignoreReason ?? "Notifikasi diabaikan (OTP/promo/tanpa nominal).",
    };
  }

  // Cari dompet & kategori yang cocok milik user
  const [{ data: wallets }, { data: categories }] = await Promise.all([
    supabase
      .from("wallets")
      .select("id, name")
      .eq("user_id", user.id)
      .eq("is_archived", false)
      .order("created_at", { ascending: true }),
    supabase
      .from("categories")
      .select("id, name, type")
      .eq("user_id", user.id),
  ]);

  const matchedWallet =
    (wallets ?? []).find(
      (w) =>
        parsed.walletHint &&
        w.name.toLowerCase() === parsed.walletHint.toLowerCase()
    ) ?? wallets?.[0];

  if (!matchedWallet) {
    return { error: "Belum ada dompet aktif di akunmu." };
  }

  const matchedCategory =
    (categories ?? []).find(
      (c) =>
        c.type === parsed.type &&
        parsed.categoryHint &&
        c.name.toLowerCase() === parsed.categoryHint.toLowerCase()
    ) ??
    (categories ?? []).find((c) => c.type === parsed.type) ??
    null;

  const { data: tx, error: txError } = await supabase
    .from("transactions")
    .insert({
      user_id: user.id,
      type: parsed.type,
      amount: parsed.amount,
      wallet_id: matchedWallet.id,
      category_id: matchedCategory?.id ?? null,
      note: parsed.note,
      transaction_date: toLocalIsoDate(new Date()),
    })
    .select("id")
    .single();

  if (txError) return { error: txError.message };

  await supabase.from("webhook_logs").insert({
    user_id: user.id,
    app_name: input.app || "Simulasi",
    raw_title: input.title,
    raw_body: input.body,
    status: "recorded",
    message: `Tercatat ke ${matchedWallet.name}${matchedCategory ? ` · ${matchedCategory.name}` : ""}`,
    parsed_amount: parsed.amount,
    parsed_type: parsed.type,
    transaction_id: tx?.id ?? null,
  });

  revalidatePath("/automation");
  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/analytics");
  revalidatePath("/budget");

  return {
    status: "recorded",
    message: `Berhasil dicatat: ${parsed.note} (${matchedWallet.name})`,
  };
}

export async function clearWebhookLogs() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase
    .from("webhook_logs")
    .delete()
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/automation");
  return { success: true };
}
