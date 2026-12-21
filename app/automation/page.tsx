import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import {
  AutomationPageClient,
  type WebhookLogItem,
} from "@/components/automation-page-client";

function AutomationSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="h-10 w-60 rounded-lg bg-muted/60" />
      <div className="h-44 rounded-xl bg-muted/60" />
      <div className="h-48 rounded-xl bg-muted/60" />
    </div>
  );
}

async function AutomationContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: tokenRow, error: tokenErr }, { data: logsData, error: logsErr }] =
    await Promise.all([
      supabase
        .from("user_api_tokens")
        .select("token_prefix")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("webhook_logs")
        .select(
          "id, app_name, raw_title, raw_body, status, message, parsed_amount, parsed_type, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

  const tablesMissing = Boolean(
    tokenErr?.code === "42P01" ||
      tokenErr?.code === "PGRST205" ||
      logsErr?.code === "42P01" ||
      logsErr?.code === "PGRST205"
  );

  const logs: WebhookLogItem[] = (logsData ?? []).map((row) => ({
    id: row.id,
    appName: row.app_name,
    rawTitle: row.raw_title ?? "",
    rawBody: row.raw_body ?? "",
    status: row.status,
    message: row.message ?? "",
    parsedAmount: row.parsed_amount ? Number(row.parsed_amount) : null,
    parsedType: row.parsed_type ?? null,
    createdAt: row.created_at,
  }));

  return (
    <AutomationPageClient
      tokenPrefix={tokenRow?.token_prefix ?? null}
      logs={logs}
      tablesMissing={tablesMissing}
    />
  );
}

export default function AutomationPage() {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="max-w-2xl mx-auto px-4 py-5 pb-24 md:pb-16">
        <Suspense fallback={<AutomationSkeleton />}>
          <AutomationContent />
        </Suspense>
      </main>
    </div>
  );
}
