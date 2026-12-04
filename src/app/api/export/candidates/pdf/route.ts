import { staffOrResponse } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { getSettings } from "@/lib/settings";
import { resolveSelection } from "@/lib/candidate-selection";
import { buildCandidatesPdf, isSubmitted, loadCandidates } from "@/lib/pdf/candidate-report";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const MAX = 100;

/** One combined PDF for the selected candidates (?ids=a&ids=b…), one candidate per section. */
export async function GET(req: Request) {
  const user = await staffOrResponse("candidates.export");
  if (user instanceof Response) return user;
  const sp = new URL(req.url).searchParams;
  const sel = await resolveSelection((k) => sp.get(k), (k) => sp.getAll(k), MAX);
  const ids = sel.ids;
  if (!ids.length) return jsonError(400, "Select at least one candidate.", "VALIDATION");
  if (sel.total > MAX) return jsonError(400, `Select up to ${MAX} candidates per PDF (${sel.total} selected).`, "VALIDATION");

  const cands = (await loadCandidates(ids)).filter(isSubmitted);
  if (!cands.length) return jsonError(409, "None of the selected candidates has submitted the test yet.", "NOT_SUBMITTED");

  const settings = await getSettings();
  const pdf = await buildCandidatesPdf(cands, { company: settings.companyName, generatedBy: user.name });
  await audit({ type: "STAFF", id: user.id }, "export.candidates_pdf", null, { count: cands.length, skipped: ids.length - cands.length });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="candidates-answers-${new Date().toISOString().slice(0, 10)}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
