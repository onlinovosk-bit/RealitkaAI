import { NextResponse } from "next/server";
import { createTask } from "@/lib/tasks-store";
import { createActivity } from "@/lib/activities-store";
import { autoErrorCapture } from "@/lib/auto-error-capture";
import { createClient } from "@/lib/supabase/server";
import { checkAiRateLimit } from "@/lib/ai/rate-guard";
import { sameAgency } from "@/lib/tenant-scope";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const rateLimitBlock = await checkAiRateLimit(user.id, "tasks:create", 30);
    if (rateLimitBlock) return NextResponse.json(rateLimitBlock, { status: 429 });

    const { data: callerProfile } = await supabase
      .from("profiles").select("agency_id").eq("auth_user_id", user.id).maybeSingle();

    const body = await request.json();

    if (!String(body.leadId ?? "").trim()) {
      return NextResponse.json(
        {
          ok: false,
          error: "Vyber lead. Úloha bez leadu sa nedá uložiť.",
        },
        { status: 400 }
      );
    }

    // Fail-closed session agency vs body lead — RLS uses profile_agencies_for_auth()
    // (multi-agency / confirmed-email), so without this gate a dual-tenant user can
    // attach tasks to a sibling agency's lead.
    const { data: leadRow } = await supabase
      .from("leads").select("agency_id").eq("id", body.leadId).maybeSingle();
    if (!sameAgency(callerProfile?.agency_id, leadRow?.agency_id)) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const task = await createTask({
      leadId: body.leadId,
      assignedProfileId: body.assignedProfileId ?? null,
      title: body.title ?? "",
      description: body.description ?? "",
      status: body.status ?? "open",
      priority: body.priority ?? "medium",
      dueAt: body.dueAt ?? null,
    }, supabase);

    await createActivity({
      leadId: task.leadId ?? null,
      type: "Úloha",
      title: "Vytvorená úloha",
      text: `Bola vytvorená úloha: ${task.title}.`,
      entityType: "task",
      entityId: task.id,
      actorName: "Systém",
      source: "tasks",
      severity: "info",
      meta: {
        priority: task.priority,
        status: task.status,
      },
    }, supabase);

    return NextResponse.json({ ok: true, task });
  } catch (error) {
    const result = autoErrorCapture(error, "POST /api/tasks");
    return NextResponse.json(result, { status: 400 });
  }
}
