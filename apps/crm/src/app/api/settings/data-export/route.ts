export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-response";
import {
  buildAgencyExportFiles,
  buildAgencyExportZip,
  EXPORT_DATASETS,
  ExportLimitError,
  exportFilename,
  parseExportTarget,
  resolveExportAccess,
} from "@/lib/data-export/agency-export";
import { resolveProfileForAuthUser } from "@/lib/profiles/resolve-profile-for-auth";
import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { incrementUsageMetric } from "@/lib/usage-metrics";

const EXPORTS_PER_10_MIN = 10;
const NO_STORE = { "Cache-Control": "no-store" } as const;

/**
 * GET /api/settings/data-export?dataset=all|leads|contacts|properties
 *
 * Export údajov vlastnej agentúry: `all` = ZIP so všetkými CSV, inak jeden CSV súbor.
 * Agentúra sa berie výhradne z profilu prihláseného používateľa; dostupné je majiteľovi a manažérovi.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return errorResponse("Unauthorized", 401);

  const target = parseExportTarget(new URL(request.url).searchParams.get("dataset"));
  if (!target) {
    return errorResponse(`Neznámy dataset. Povolené: all, ${EXPORT_DATASETS.join(", ")}.`, 400);
  }

  const { profile } = await resolveProfileForAuthUser(
    supabase,
    user.id,
    "id, agency_id, role",
    user.email,
  );
  const access = resolveExportAccess({ role: profile?.role, agencyId: profile?.agency_id });
  if (!access.ok) return errorResponse(access.error, access.status);

  const limit = await rateLimit(`data-export:${user.id}`, EXPORTS_PER_10_MIN, 10 * 60_000);
  if (!limit.allowed) {
    return errorResponse("Príliš veľa exportov. Skúste to znova o niekoľko minút.", 429);
  }

  try {
    const now = new Date();
    const datasets = target === "all" ? EXPORT_DATASETS : [target];
    const files = await buildAgencyExportFiles(supabase, access.agencyId, datasets);

    await incrementUsageMetric({ agencyId: access.agencyId, metric: "agency_data_export" });

    const rowCounts = files.map((file) => `${file.name}=${file.rowCount}`).join(",");
    const filename = exportFilename(target, now);
    const headers = {
      ...NO_STORE,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Export-Rows": rowCounts,
    };

    if (target === "all") {
      const zip = buildAgencyExportZip(files, access.agencyId, now);
      return new NextResponse(new Uint8Array(zip), {
        headers: { ...headers, "Content-Type": "application/zip" },
      });
    }

    return new NextResponse(files[0].csv, {
      headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" },
    });
  } catch (error) {
    if (error instanceof ExportLimitError) return errorResponse(error.message, 413);
    console.error("[data-export] failed:", error instanceof Error ? error.message : error);
    return errorResponse("Export sa nepodarilo vytvoriť. Skúste to znova alebo napíšte na support@revolis.ai.", 500);
  }
}
