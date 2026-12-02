// Extract plain text from uploaded study material (PDF, Word .docx, text).
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // hard ceiling; the working limit is in Settings → AI
export const MAX_SOURCE_CHARS = 60_000; // ~15k tokens sent to the model

export class ExtractError extends Error {}

export async function extractText(file: File): Promise<{ text: string; pages?: number }> {
  if (file.size === 0) throw new ExtractError("The file is empty.");
  if (file.size > MAX_UPLOAD_BYTES) throw new ExtractError("File is larger than 50 MB.");
  const name = file.name.toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());

  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(buf);
    const { text, totalPages } = await pdfText(pdf, { mergePages: true });
    return { text: clean(Array.isArray(text) ? text.join("\n") : text), pages: totalPages };
  }
  if (name.endsWith(".docx") || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(buf) });
    return { text: clean(value) };
  }
  if (name.endsWith(".doc")) throw new ExtractError("Old .doc files are not supported — save it as .docx or PDF.");
  if (/\.(txt|md|csv)$/.test(name) || file.type.startsWith("text/")) {
    return { text: clean(new TextDecoder().decode(buf)) };
  }
  throw new ExtractError("Unsupported file type. Upload a PDF, Word (.docx) or text file.");
}

function clean(s: string) {
  return s
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
