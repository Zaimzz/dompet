"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { toLocalIsoDate } from "@/lib/format";

const subscriptionSchema = z.object({
  name: z.string().trim().min(1, "Nama langganan wajib diisi").max(60),
  amount: z.number().int().positive("Nominal harus lebih dari 0"),
  billingCycle: z.enum(["monthly", "yearly"]),
  dueDay: z.number().int().min(1).max(31),
  walletId: z.string().uuid("Pilih dompet default"),
  categoryId: z.string().uuid("Pilih kategori"),
});

export type SubscriptionFormInput = z.infer<typeof subscriptionSchema>;

export async function createSubscription(input: SubscriptionFormInput) {
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Data langganan tidak valid",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase.from("subscriptions").insert({
    user_id: user.id,
    name: parsed.data.name,
    amount: parsed.data.amount,
    billing_cycle: parsed.data.billingCycle,
    due_day: parsed.data.dueDay,
    wallet_id: parsed.data.walletId,
    category_id: parsed.data.categoryId,
    is_active: true,
  });

  if (error) return { error: error.message };

  revalidatePath("/budget");
  revalidatePath("/");
  return { success: true };
}

export async function deleteSubscription(id: string) {
  if (!id) return { error: "ID langganan tidak valid" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase
    .from("subscriptions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/budget");
  revalidatePath("/");
  return { success: true };
}

export async function markSubscriptionPaid(id: string) {
  if (!id) return { error: "ID langganan tidak valid" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { data: sub, error: fetchError } = await supabase
    .from("subscriptions")
    .select("id, name, amount, wallet_id, category_id, last_paid_month")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !sub) {
    return { error: "Langganan tidak ditemukan." };
  }

  const todayIso = toLocalIsoDate(new Date());
  const currentMonth = todayIso.slice(0, 7);

  if (sub.last_paid_month === currentMonth) {
    return { error: "Langganan ini sudah ditandai lunas bulan ini." };
  }

  // 1. Catat transaksi pengeluaran otomatis
  const { error: txError } = await supabase.from("transactions").insert({
    user_id: user.id,
    type: "expense",
    amount: sub.amount,
    wallet_id: sub.wallet_id,
    category_id: sub.category_id,
    note: `Langganan: ${sub.name}`,
    transaction_date: todayIso,
  });

  if (txError) return { error: txError.message };

  // 2. Tandai lunas untuk bulan ini
  const { error: updateError } = await supabase
    .from("subscriptions")
    .update({ last_paid_month: currentMonth })
    .eq("id", sub.id)
    .eq("user_id", user.id);

  if (updateError) return { error: updateError.message };

  revalidatePath("/budget");
  revalidatePath("/");
  return { success: true };
}
