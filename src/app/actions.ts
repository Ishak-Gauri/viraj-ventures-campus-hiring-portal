"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";

/** Home page "Have a drive code?" box: open that drive, or search for it when the code is not exact. */
export async function openDriveByCode(fd: FormData) {
  const raw = String(fd.get("code") ?? "").trim();
  // Accept a pasted full link too: https://…/drive/demo-drive → demo-drive
  const code = (raw.match(/\/drive\/([^/?#\s]+)/)?.[1] ?? raw).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 80);
  if (!code) redirect("/#drives");
  const drive = await prisma.drive.findUnique({ where: { code }, select: { code: true } });
  if (drive) redirect(`/drive/${drive.code}`);
  redirect(`/?q=${encodeURIComponent(raw.slice(0, 80))}#drives`);
}
