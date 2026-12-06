import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { deleteTask, updateTask } from "@/lib/tasks-store";
import { createActivity } from "@/lib/activities-store";
import { sameAgency } from "@/lib/tenant-scope";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  const { data: callerProfile } = await supabase
    .from("profiles").select("agency_id").eq("auth_user_id", user.id).maybeSingle();

  try {
    const { id } = await params;
    const body = await request.json();

    if (!String(body.leadId ?? "").trim()) {
      return NextResponse.json(
        { ok: false, error: "Vyber lead. Úloha bez leadu sa nedá uložiť." },
        { status: 400 }
      );
    }

    // Fail-closed: tasks have no agency_id column — tenant is lead_id → leads.agency_id.
    // Under profile_agencies_for_auth() multi-agency RLS, checking only body.leadId
    // allows hijacking a sibling-tenant task by reassigning it to a session-agency lead.
    if (!callerProfile?.agency_id) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const { data: taskRow } = await supabase
      .from("tasks").select("lead_id").eq("id", id).maybeSingle();
    if (!taskRow?.lead_id) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const [{ data: existingLeadRow }, { data: bodyLeadRow }] = await Promise.all([
      supabase.from("leads").select("agency_id").eq("id", taskRow.lead_id).maybeSingle(),
      supabase.from("leads").select("agency_id").eq("id", body.leadId).maybeSingle(),
    ]);

    if (!sameAgency(callerProfile.agency_id, existingLeadRow?.agency_id)) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }
    if (!sameAgency(callerProfile.agency_id, bodyLeadRow?.agency_id)) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    const completedAt =
      body.status === "done" ? new Date().toISOString() : body.completedAt ?? null;

    const task = await updateTask(id, {
      leadId:            body.leadId,
      assignedProfileId: body.assignedProfileId,
      title:             body.title,
      description:       body.description,
      status:            body.status,
      priority:          body.priority,
      dueAt:             body.dueAt,
      completedAt,
    }, supabase);

    await createActivity({
      leadId:     task.leadId ?? null,
      type:       "Úloha",
      title:      "Upravená úloha",
      text:       task.status === "done"
        ? `Úloha "${task.title}" bola označená ako dokončená.`
        : `Úloha "${task.title}" bola upravená.`,
      entityType: "task",
      entityId:   task.id,
      actorName:  "Systém",
      source:     "tasks",
      severity:   task.status === "done" ? "success" : "info",
      meta:       { priority: task.priority, status: task.status },
    }, supabase);

    return NextResponse.json({ ok: true, task });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Nepodarilo sa upraviť úlohu." },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  const { data: callerProfile } = await supabase
    .from("profiles").select("agency_id").eq("auth_user_id", user.id).maybeSingle();

  try {
    const { id } = await params;

    // Fail-closed: volajúci bez agentúry nesmie mazať nič (tasks nemá vlastný agency_id,
    // tenant sa odvodzuje z leadu).
    if (!callerProfile?.agency_id) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }
    const { data: taskRow } = await supabase
      .from("tasks").select("lead_id").eq("id", id).maybeSingle();
    // Fail-closed: task without lead has no resolvable tenant — refuse delete.
    if (!taskRow?.lead_id) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }
    const { data: leadRow } = await supabase
      .from("leads").select("agency_id").eq("id", taskRow.lead_id).maybeSingle();
    if (!sameAgency(callerProfile.agency_id, leadRow?.agency_id)) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }

    await deleteTask(id, supabase);

    await createActivity({
      leadId:     null,
      type:       "Úloha",
      title:      "Zmazaná úloha",
      text:       "Úloha bola zmazaná zo systému.",
      entityType: "task",
      entityId:   id,
      actorName:  "Systém",
      source:     "tasks",
      severity:   "warning",
    }, supabase);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Nepodarilo sa zmazať úlohu." },
      { status: 400 }
    );
  }
}
