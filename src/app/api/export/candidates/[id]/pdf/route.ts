import { staffOrResponse } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { getSettings } from "@/lib/settings";
import { buildCandidatesPdf, isSubmitted, loadCandidates } from "@/lib/pdf/candidate-report";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** PDF of one candidate's submitted test: questions, options, selected vs correct answers, marks. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await staffOrResponse("candidates.view");
  if (user instanceof Response) return user;
  const { id } = await params;
  const [c] = await loadCandidates([id]);
  if (!c) return jsonError(404, "Candidate not found", "NOT_FOUND");
  if (!isSubmitted(c)) return jsonError(409, "The PDF is available after the candidate submits the test (or time runs out).", "NOT_SUBMITTED");

  const settings = await getSettings();
  const pdf = await buildCandidatesPdf([c], { company: settings.companyName, generatedBy: user.name });
  await audit({ type: "STAFF", id: user.id }, "export.candidate_pdf", { type: "Candidate", id });
  const fileName = `${(c.candidateCode ?? c.rollNumber).replace(/[^A-Za-z0-9-]/g, "")}-${c.fullName.replace(/[^A-Za-z0-9]+/g, "-")}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
