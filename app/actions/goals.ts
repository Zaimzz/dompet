"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const createGoalSchema = z.object({
  name: z.string().trim().min(1, "Nama target wajib diisi").max(60),
  targetAmount: z.number().int().positive("Target nominal harus lebih dari 0"),
  currentAmount: z.number().int().min(0).default(0),
  deadline: z.string().nullable().optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#059669"),
});

export type CreateGoalInput = z.infer<typeof createGoalSchema>;

export async function createGoal(input: CreateGoalInput) {
  const parsed = createGoalSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data target tidak valid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase.from("savings_goals").insert({
    user_id: user.id,
    name: parsed.data.name,
    target_amount: parsed.data.targetAmount,
    current_amount: parsed.data.currentAmount,
    deadline: parsed.data.deadline || null,
    color: parsed.data.color,
  });

  if (error) return { error: error.message };

  revalidatePath("/budget");
  revalidatePath("/");
  return { success: true };
}

export async function contributeGoal(id: string, amount: number) {
  if (!id) return { error: "ID target tidak valid" };
  if (!Number.isInteger(amount) || amount <= 0) {
    return { error: "Nominal setoran harus lebih dari 0" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { data: goal, error: fetchError } = await supabase
    .from("savings_goals")
    .select("id, current_amount")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !goal) {
    return { error: "Target tabungan tidak ditemukan." };
  }

  const nextAmount = (Number(goal.current_amount) || 0) + amount;

  const { error } = await supabase
    .from("savings_goals")
    .update({ current_amount: nextAmount })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/budget");
  revalidatePath("/");
  return { success: true };
}

export async function deleteGoal(id: string) {
  if (!id) return { error: "ID target tidak valid" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase
    .from("savings_goals")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/budget");
  revalidatePath("/");
  return { success: true };
}
