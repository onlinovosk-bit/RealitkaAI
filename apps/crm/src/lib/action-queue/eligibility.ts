import type { FirstContactAttempt } from "@/lib/lead-contact-events/types";

/**
 * Action Queue eligibility — the data contract for "komu volať dnes".
 *
 * Pure and fail-closed. It is NOT wired into the dashboard: the audit found
 * `lead_events` is not in master-data-sourcing-map, so wiring waits for the
 * map entry and a written 6(1)(f) balancing test (docs/architecture/
 * action-queue-data-contract.md). Until then this module only fixes the rules.
 *
 * Rule: a lead is shown only when every fact needed to show it SAFELY is
 * known. A missing fact is a reason to hide the lead, never to default to
 * "Nový". The caller passes the RAW source row status, before `mapRowToLead`
 * folds unknown statuses into "Nový".
 */

export const FORBIDDEN_RAW_STATUSES = ["Neoslovovať", "Archivovaný", "Stratený", "Uzavretý"] as const;

export type QueueExclusion =
  | "wrong_agency"
  | "not_assigned_to_caller"
  | "forbidden_status"
  | "do_not_contact"
  | "archived"
  | "do_not_contact_unknown"
  | "archived_unknown"
  | "created_at_missing"
  | "outside_window"
  | "not_new_status"
  | "already_contacted"
  | "contact_state_unknown";

export type ContactKind = "first" | "repeated";

export interface QueueCandidate {
  id: string;
  agencyId: string | null;
  assignedProfileId: string | null;
  /** Raw `leads.status`, before any mapping. */
  rawStatus: string | null;
  createdAt: string | null;
  /** Explicit flags. `null` = the source cannot say (no column / not read). */
  doNotContact: boolean | null;
  archived: boolean | null;
  /** `leads.last_contact_at` — confirmed outbound send only. */
  lastContactAt: string | null;
  /** From `getFirstContactAttemptAt`. `unknown` is not `none`. */
  firstContactAttempt: FirstContactAttempt;
}

export interface QueueCaller {
  agencyId: string;
  profileId: string;
}

export type QueueDecision =
  | { eligible: true; kind: ContactKind }
  | { eligible: false; reason: QueueExclusion };

export const QUEUE_WINDOW_DAYS = 14;
const MS_PER_DAY = 86_400_000;

export function decideQueueEligibility(
  lead: QueueCandidate,
  caller: QueueCaller,
  nowMs: number,
): QueueDecision {
  if (!lead.agencyId || lead.agencyId !== caller.agencyId) {
    return { eligible: false, reason: "wrong_agency" };
  }
  if (!lead.assignedProfileId || lead.assignedProfileId !== caller.profileId) {
    return { eligible: false, reason: "not_assigned_to_caller" };
  }
  const raw = (lead.rawStatus ?? "").trim();
  if ((FORBIDDEN_RAW_STATUSES as readonly string[]).includes(raw)) {
    return {
      eligible: false,
      reason: raw === "Neoslovovať" ? "do_not_contact" : raw === "Archivovaný" ? "archived" : "forbidden_status",
    };
  }
  if (lead.doNotContact === true) return { eligible: false, reason: "do_not_contact" };
  if (lead.doNotContact === null) return { eligible: false, reason: "do_not_contact_unknown" };
  if (lead.archived === true) return { eligible: false, reason: "archived" };
  if (lead.archived === null) return { eligible: false, reason: "archived_unknown" };
  if (raw !== "Nový" && raw !== "new") return { eligible: false, reason: "not_new_status" };

  const createdMs = lead.createdAt ? Date.parse(lead.createdAt) : Number.NaN;
  if (!Number.isFinite(createdMs)) return { eligible: false, reason: "created_at_missing" };
  if (createdMs < nowMs - QUEUE_WINDOW_DAYS * MS_PER_DAY || createdMs > nowMs) {
    return { eligible: false, reason: "outside_window" };
  }

  const attempt = lead.firstContactAttempt;
  if (attempt.state === "unknown") return { eligible: false, reason: "contact_state_unknown" };
  if (attempt.state === "known") {
    // A human already tried. That is a follow-up, not a first call: it belongs
    // to a different queue and must not be counted as "first contact".
    return { eligible: false, reason: "already_contacted" };
  }
  if (lead.lastContactAt) return { eligible: false, reason: "already_contacted" };
  return { eligible: true, kind: "first" };
}

export function buildActionQueue(
  leads: readonly QueueCandidate[],
  caller: QueueCaller,
  nowMs: number,
) {
  const eligible: Array<{ id: string; kind: ContactKind }> = [];
  const excluded: Record<string, number> = {};
  for (const lead of leads) {
    const d = decideQueueEligibility(lead, caller, nowMs);
    if (d.eligible) eligible.push({ id: lead.id, kind: d.kind });
    else excluded[d.reason] = (excluded[d.reason] ?? 0) + 1;
  }
  return { eligible, excluded };
}
