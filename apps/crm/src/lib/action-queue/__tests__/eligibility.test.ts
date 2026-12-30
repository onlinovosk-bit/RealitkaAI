import { describe, expect, it } from "vitest";
import { buildActionQueue, decideQueueEligibility, type QueueCandidate } from "../eligibility";

const NOW = Date.parse("2026-12-30T08:00:00Z");
const caller = { agencyId: "ag1", profileId: "p1" };
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString();

const base: QueueCandidate = {
  id: "l1",
  agencyId: "ag1",
  assignedProfileId: "p1",
  rawStatus: "Nový",
  createdAt: day(1),
  doNotContact: false,
  archived: false,
  lastContactAt: null,
  firstContactAttempt: { state: "none" },
};
const reason = (o: Partial<QueueCandidate>) => {
  const d = decideQueueEligibility({ ...base, ...o }, caller, NOW);
  return d.eligible ? "OK" : d.reason;
};

describe("Action Queue eligibility (fail-closed)", () => {
  it("fresh, assigned, no contact → first-contact", () => {
    expect(decideQueueEligibility(base, caller, NOW)).toEqual({ eligible: true, kind: "first" });
  });
  it("raw 'Neoslovovať' / 'Archivovaný' never become 'Nový'", () => {
    expect(reason({ rawStatus: "Neoslovovať" })).toBe("do_not_contact");
    expect(reason({ rawStatus: "Archivovaný" })).toBe("archived");
  });
  it("explicit flags and unknown flags hide the lead", () => {
    expect(reason({ doNotContact: true })).toBe("do_not_contact");
    expect(reason({ doNotContact: null })).toBe("do_not_contact_unknown");
    expect(reason({ archived: true })).toBe("archived");
    expect(reason({ archived: null })).toBe("archived_unknown");
  });
  it("tenant and owner are checked against the session, not the row", () => {
    expect(reason({ agencyId: "ag2" })).toBe("wrong_agency");
    expect(reason({ agencyId: null })).toBe("wrong_agency");
    expect(reason({ assignedProfileId: "p2" })).toBe("not_assigned_to_caller");
    expect(reason({ assignedProfileId: null })).toBe("not_assigned_to_caller");
  });
  it("created_at missing / out of window hides the lead", () => {
    expect(reason({ createdAt: null })).toBe("created_at_missing");
    expect(reason({ createdAt: "garbage" })).toBe("created_at_missing");
    expect(reason({ createdAt: day(20) })).toBe("outside_window");
    expect(reason({ createdAt: new Date(NOW + 1000).toISOString() })).toBe("outside_window");
  });
  it("first vs repeated contact stay separate; unknown is not none", () => {
    expect(reason({ firstContactAttempt: { state: "known", occurredAt: day(0.5) } })).toBe("already_contacted");
    expect(reason({ firstContactAttempt: { state: "unknown", attempts: 2 } })).toBe("contact_state_unknown");
    expect(reason({ lastContactAt: day(0.2) })).toBe("already_contacted");
  });
  it("buildActionQueue counts why leads were hidden", () => {
    const r = buildActionQueue(
      [base, { ...base, id: "x", rawStatus: "Neoslovovať" }, { ...base, id: "y", archived: null }],
      caller,
      NOW,
    );
    expect(r.eligible).toEqual([{ id: "l1", kind: "first" }]);
    expect(r.excluded).toEqual({ do_not_contact: 1, archived_unknown: 1 });
  });
});
