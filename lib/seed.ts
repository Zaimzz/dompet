import type { SupabaseClient } from "@supabase/supabase-js";

const DEFAULT_WALLETS = [
  {
    name: "Cash",
    type: "cash",
    initial_balance: 0,
    color: "#10B981",
    icon: "banknote",
  },
  {
    name: "BCA",
    type: "bank",
    initial_balance: 0,
    color: "#3B82F6",
    icon: "landmark",
  },
  {
    name: "BTN",
    type: "bank",
    initial_balance: 0,
    color: "#F97316",
    icon: "landmark",
  },
  {
    name: "GoPay",
    type: "ewallet",
    initial_balance: 0,
    color: "#06B6D4",
    icon: "smartphone",
  },
  {
    name: "Dana",
    type: "ewallet",
    initial_balance: 0,
    color: "#3B82F6",
    icon: "smartphone",
  },
  {
    name: "ShopeePay",
    type: "ewallet",
    initial_balance: 0,
    color: "#EC4899",
    icon: "smartphone",
  },
] as const;

const DEFAULT_CATEGORIES = [
  {
    name: "Makan & Minum",
    type: "expense",
    icon: "utensils",
    color: "#F97316",
    keywords: [
      "kopi",
      "makan",
      "jajan",
      "bakso",
      "nasi",
      "minum",
      "sarapan",
      "snack",
      "cafe",
      "es",
      "teh",
      "ayam",
      "mie",
    ],
  },
  {
    name: "Transport",
    type: "expense",
    icon: "car",
    color: "#3B82F6",
    keywords: [
      "bensin",
      "gojek",
      "grab",
      "ojek",
      "parkir",
      "tol",
      "kereta",
      "bus",
      "transjakarta",
      "mrt",
    ],
  },
  {
    name: "Belanja",
    type: "expense",
    icon: "shopping-bag",
    color: "#EC4899",
    keywords: [
      "belanja",
      "indomaret",
      "alfamart",
      "shopee",
      "tokopedia",
      "baju",
      "sabun",
      "supermarket",
    ],
  },
  {
    name: "Tagihan & Rutin",
    type: "expense",
    icon: "receipt",
    color: "#EAB308",
    keywords: [
      "listrik",
      "internet",
      "wifi",
      "air",
      "kos",
      "pulsa",
      "kuota",
      "spotify",
      "icloud",
      "tagihan",
    ],
  },
  {
    name: "Langganan AI",
    type: "expense",
    icon: "sparkles",
    color: "#8B5CF6",
    keywords: [
      "chatgpt",
      "claude",
      "gemini",
      "cursor",
      "copilot",
      "ai",
      "openai",
      "anthropic",
    ],
  },
  {
    name: "Hiburan",
    type: "expense",
    icon: "gamepad-2",
    color: "#14B8A6",
    keywords: [
      "nonton",
      "bioskop",
      "game",
      "netflix",
      "youtube",
      "steam",
      "hiburan",
    ],
  },
  {
    name: "Lainnya",
    type: "expense",
    icon: "tag",
    color: "#71717A",
    keywords: ["lainnya", "misc"],
  },
  {
    name: "Gaji",
    type: "income",
    icon: "briefcase",
    color: "#10B981",
    keywords: ["gaji", "salary", "bulanan"],
  },
  {
    name: "Freelance & Bonus",
    type: "income",
    icon: "coins",
    color: "#22C55E",
    keywords: ["bonus", "freelance", "proyek", "project", "masuk", "transferan"],
  },
];

const seedingPromises = new Map<string, Promise<void>>();

export async function ensureUserDefaults(
  supabase: SupabaseClient,
  userId: string
) {
  const existing = seedingPromises.get(userId);
  if (existing) {
    return existing;
  }

  const run = (async () => {
    const [{ count: walletCount }, { count: categoryCount }] = await Promise.all([
      supabase
        .from("wallets")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId),
      supabase
        .from("categories")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId),
    ]);

    const tasks: PromiseLike<unknown>[] = [];

    if ((walletCount ?? 0) === 0) {
      tasks.push(
        supabase.from("wallets").insert(
          DEFAULT_WALLETS.map((w) => ({
            ...w,
            user_id: userId,
          }))
        )
      );
    }

    if ((categoryCount ?? 0) === 0) {
      tasks.push(
        supabase.from("categories").insert(
          DEFAULT_CATEGORIES.map((c) => ({
            ...c,
            user_id: userId,
          }))
        )
      );
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  })();

  seedingPromises.set(userId, run);
  try {
    await run;
  } finally {
    seedingPromises.delete(userId);
  }
}
