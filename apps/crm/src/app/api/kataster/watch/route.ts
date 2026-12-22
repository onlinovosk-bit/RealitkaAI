import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAccountTierFromProfile } from "@/lib/license/access";

const MARKET_VISION_LIMIT = 100;

/** Protocol Authority (and founder) may watch without the Market Vision slot cap. */
export function hasUnlimitedKatasterWatch(profile: {
  account_tier?: string | null;
  ui_role?: string | null;
  role?: string | null;
} | null): boolean {
  return resolveAccountTierFromProfile(profile) === "protocol_authority";
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!profile?.id) {
    return NextResponse.json({ ok: false, error: "Profile not found" }, { status: 404 });
  }

  const { count, error } = await supabase
    .from("watched_parcels")
    .select("*", { count: "exact", head: true })
    .eq("profile_id", profile.id)
    .eq("status", "active");

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    count: count ?? 0,
    marketVisionLimit: MARKET_VISION_LIMIT,
  });
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    parcelId?: string;
    leadId?: string;
    // Ignored: clients used to send accountTier to skip the 100-slot cap.
    // Entitlement is resolved only from the caller's profile below.
    accountTier?: string;
  };
  const parcelId = body.parcelId?.trim();

  if (!parcelId) {
    return NextResponse.json({ ok: false, error: "parcelId je povinné" }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, account_tier, ui_role, role")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (!profile?.id) {
    return NextResponse.json({ ok: false, error: "Profile not found" }, { status: 404 });
  }

  const { count } = await supabase
    .from("watched_parcels")
    .select("*", { count: "exact", head: true })
    .eq("profile_id", profile.id)
    .eq("status", "active");

  if (!hasUnlimitedKatasterWatch(profile) && (count ?? 0) >= MARKET_VISION_LIMIT) {
    return NextResponse.json(
      { ok: false, error: "Limit Market Vision (100) bol dosiahnutý." },
      { status: 403 },
    );
  }

  const { error } = await supabase.from("watched_parcels").upsert(
    {
      profile_id: profile.id,
      lead_id: body.leadId ?? null,
      parcel_id: parcelId,
      status: "active",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "profile_id,parcel_id" },
  );

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
