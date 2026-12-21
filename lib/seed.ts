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
    name: "Sedekah",
    type: "income",
    icon: "heart-handshake",
    color: "#10B981",
    keywords: ["sedekah", "hadiah", "pemberian", "tf", "ibu", "ayah", "orang tua"],
  },
  {
    name: "Beasiswa",
    type: "income",
    icon: "graduation-cap",
    color: "#06B6D4",
    keywords: ["beasiswa", "kip", "stipend", "bantuan"],
  },
  {
    name: "Gaji",
    type: "income",
    icon: "briefcase",
    color: "#22C55E",
    keywords: ["gaji", "salary", "bulanan", "bonus", "freelance"],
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
    } else {
      // Sinkronkan kategori pemasukan & pengeluaran terbaru
      const { data: userCats } = await supabase
        .from("categories")
        .select("id, name, type")
        .eq("user_id", userId);

      const allCats = userCats ?? [];
      const incomeNames = new Set(
        allCats
          .filter((c) => c.type === "income")
          .map((c) => c.name.toLowerCase())
      );

      if (incomeNames.has("freelance & bonus")) {
        tasks.push(
          supabase
            .from("categories")
            .delete()
            .eq("user_id", userId)
            .eq("type", "income")
            .eq("name", "Freelance & Bonus")
        );
      }

      const missingIncome = DEFAULT_CATEGORIES.filter(
        (c) => c.type === "income" && !incomeNames.has(c.name.toLowerCase())
      );

      if (missingIncome.length > 0) {
        tasks.push(
          supabase.from("categories").insert(
            missingIncome.map((c) => ({
              ...c,
              user_id: userId,
            }))
          )
        );
      }

      // Gabungkan "Langganan AI" ke "Tagihan & Rutin"
      const aiCats = allCats.filter(
        (c) => c.type === "expense" && c.name.toLowerCase() === "langganan ai"
      );
      const billsCat = allCats.find(
        (c) =>
          c.type === "expense" && c.name.toLowerCase() === "tagihan & rutin"
      );

      if (aiCats.length > 0) {
        const aiIds = aiCats.map((c) => c.id);
        if (billsCat) {
          await supabase
            .from("transactions")
            .update({ category_id: billsCat.id })
            .eq("user_id", userId)
            .in("category_id", aiIds);

          const defaultBills = DEFAULT_CATEGORIES.find(
            (c) => c.name === "Tagihan & Rutin"
          );
          if (defaultBills) {
            tasks.push(
              supabase
                .from("categories")
                .update({ keywords: defaultBills.keywords })
                .eq("id", billsCat.id)
            );
          }
        }

        tasks.push(
          supabase
            .from("categories")
            .delete()
            .eq("user_id", userId)
            .in("id", aiIds)
        );
      }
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
