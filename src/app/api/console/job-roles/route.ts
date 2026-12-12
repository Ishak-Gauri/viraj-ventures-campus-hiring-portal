import { staffOrResponse } from "@/lib/auth";
import { jsonOk } from "@/lib/api";
import { searchRoles } from "@/lib/role-search";

export const dynamic = "force-dynamic";

/**
 * Role banks for the searchable job-role dropdowns (drive form, test papers).
 *   ?q=sales        name search (starts-with first, then contains)
 *   ?ids=a,b        exact roles (to show already-picked ones)
 *   ?details=1      include question pools and the live test (drive form)
 *   ?all=1          include inactive roles (default: active only)
 * Returns at most 20 roles plus the total number of matches.
 */
export async function GET(req: Request) {
  const user = await staffOrResponse();
  if (user instanceof Response) return user;
  const sp = new URL(req.url).searchParams;
  const ids = (sp.get("ids") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const out = await searchRoles({
    q: sp.get("q") ?? "",
    ids,
    limit: Number(sp.get("limit") || 20),
    activeOnly: sp.get("all") !== "1",
    details: sp.get("details") === "1",
  });
  return jsonOk(out);
}
