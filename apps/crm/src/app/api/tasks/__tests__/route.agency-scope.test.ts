import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  createTask: vi.fn(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
  createActivity: vi.fn(),
  checkAiRateLimit: vi.fn(async () => null),
  autoErrorCapture: vi.fn((error: unknown) => ({
    ok: false,
    error: error instanceof Error ? error.message : "err",
  })),
  from: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/ai/rate-guard", () => ({ checkAiRateLimit: mocks.checkAiRateLimit }));
vi.mock("@/lib/auto-error-capture", () => ({ autoErrorCapture: mocks.autoErrorCapture }));
vi.mock("@/lib/tasks-store", () => ({
  createTask: mocks.createTask,
  updateTask: mocks.updateTask,
  deleteTask: mocks.deleteTask,
}));
vi.mock("@/lib/activities-store", () => ({ createActivity: mocks.createActivity }));

const USER = { id: "auth-user-1" };
const AGENCY_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0001";
const AGENCY_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0002";
const LEAD_A = "11111111-1111-4111-8111-111111110001";
const LEAD_B = "22222222-2222-4222-8222-222222220002";
const TASK_B = "33333333-3333-4333-8333-333333330003";

type TableRow = Record<string, unknown> | null;

function installFromRouter(opts: {
  callerAgency: string | null;
  leads?: Record<string, { agency_id: string }>;
  tasks?: Record<string, { lead_id: string | null }>;
}) {
  mocks.from.mockImplementation((table: string) => {
    if (table === "profiles") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: opts.callerAgency == null ? null : { agency_id: opts.callerAgency },
            }),
          }),
        }),
      };
    }
    if (table === "leads") {
      return {
        select: () => ({
          eq: (_col: string, id: string) => ({
            maybeSingle: async () => ({
              data: (opts.leads?.[id] ?? null) as TableRow,
            }),
          }),
        }),
      };
    }
    if (table === "tasks") {
      return {
        select: () => ({
          eq: (_col: string, id: string) => ({
            maybeSingle: async () => ({
              data: (opts.tasks?.[id] ?? null) as TableRow,
            }),
          }),
        }),
      };
    }
    throw new Error(`unexpected table ${table}`);
  });
}

describe("/api/tasks POST — session agency scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: USER } });
    mocks.createClient.mockResolvedValue({
      auth: { getUser: mocks.getUser },
      from: mocks.from,
    });
    mocks.createTask.mockResolvedValue({
      id: "task-new",
      leadId: LEAD_A,
      title: "Call",
      status: "open",
      priority: "medium",
    });
    mocks.createActivity.mockResolvedValue(undefined);
  });

  it("POST refuses sibling-tenant leadId (multi-agency RLS class)", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      leads: { [LEAD_B]: { agency_id: AGENCY_B } },
    });
    const { POST } = await import("../route");
    const res = await POST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: LEAD_B, title: "Cross-tenant" }),
      }),
    );
    expect(res.status).toBe(403);
    expect(mocks.createTask).not.toHaveBeenCalled();
  });

  it("POST refuses missing caller agency (fail-closed)", async () => {
    installFromRouter({
      callerAgency: null,
      leads: { [LEAD_A]: { agency_id: AGENCY_A } },
    });
    const { POST } = await import("../route");
    const res = await POST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: LEAD_A, title: "No agency" }),
      }),
    );
    expect(res.status).toBe(403);
    expect(mocks.createTask).not.toHaveBeenCalled();
  });

  it("POST creates when lead belongs to session agency", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      leads: { [LEAD_A]: { agency_id: AGENCY_A } },
    });
    const { POST } = await import("../route");
    const res = await POST(
      new Request("http://localhost/api/tasks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: LEAD_A, title: "OK" }),
      }),
    );
    expect(res.status).toBe(200);
    expect(mocks.createTask).toHaveBeenCalledOnce();
  });
});

describe("/api/tasks/[id] PATCH/DELETE — existing-row agency scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: USER } });
    mocks.createClient.mockResolvedValue({
      auth: { getUser: mocks.getUser },
      from: mocks.from,
    });
    mocks.updateTask.mockResolvedValue({
      id: TASK_B,
      leadId: LEAD_A,
      title: "Updated",
      status: "open",
      priority: "medium",
    });
    mocks.deleteTask.mockResolvedValue({ ok: true });
    mocks.createActivity.mockResolvedValue(undefined);
  });

  it("PATCH refuses hijack of sibling task via body.leadId in session agency", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      tasks: { [TASK_B]: { lead_id: LEAD_B } },
      leads: {
        [LEAD_B]: { agency_id: AGENCY_B },
        [LEAD_A]: { agency_id: AGENCY_A },
      },
    });
    const { PATCH } = await import("../[id]/route");
    const res = await PATCH(
      new Request(`http://localhost/api/tasks/${TASK_B}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: LEAD_A, title: "Stolen" }),
      }),
      { params: Promise.resolve({ id: TASK_B }) },
    );
    expect(res.status).toBe(403);
    expect(mocks.updateTask).not.toHaveBeenCalled();
  });

  it("PATCH refuses when body.leadId is sibling-tenant even if existing task is own", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      tasks: { [TASK_B]: { lead_id: LEAD_A } },
      leads: {
        [LEAD_A]: { agency_id: AGENCY_A },
        [LEAD_B]: { agency_id: AGENCY_B },
      },
    });
    const { PATCH } = await import("../[id]/route");
    const res = await PATCH(
      new Request(`http://localhost/api/tasks/${TASK_B}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: LEAD_B, title: "Move out" }),
      }),
      { params: Promise.resolve({ id: TASK_B }) },
    );
    expect(res.status).toBe(403);
    expect(mocks.updateTask).not.toHaveBeenCalled();
  });

  it("PATCH updates when existing and body leads match session agency", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      tasks: { [TASK_B]: { lead_id: LEAD_A } },
      leads: { [LEAD_A]: { agency_id: AGENCY_A } },
    });
    const { PATCH } = await import("../[id]/route");
    const res = await PATCH(
      new Request(`http://localhost/api/tasks/${TASK_B}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: LEAD_A, title: "OK" }),
      }),
      { params: Promise.resolve({ id: TASK_B }) },
    );
    expect(res.status).toBe(200);
    expect(mocks.updateTask).toHaveBeenCalledOnce();
  });

  it("DELETE refuses sibling-tenant task", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      tasks: { [TASK_B]: { lead_id: LEAD_B } },
      leads: { [LEAD_B]: { agency_id: AGENCY_B } },
    });
    const { DELETE } = await import("../[id]/route");
    const res = await DELETE(new Request(`http://localhost/api/tasks/${TASK_B}`), {
      params: Promise.resolve({ id: TASK_B }),
    });
    expect(res.status).toBe(403);
    expect(mocks.deleteTask).not.toHaveBeenCalled();
  });

  it("DELETE refuses task without lead (no resolvable tenant)", async () => {
    installFromRouter({
      callerAgency: AGENCY_A,
      tasks: { [TASK_B]: { lead_id: null } },
    });
    const { DELETE } = await import("../[id]/route");
    const res = await DELETE(new Request(`http://localhost/api/tasks/${TASK_B}`), {
      params: Promise.resolve({ id: TASK_B }),
    });
    expect(res.status).toBe(403);
    expect(mocks.deleteTask).not.toHaveBeenCalled();
  });
});
