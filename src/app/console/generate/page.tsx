import { redirect } from "next/navigation";

/** AI generation now lives inside each role bank ("Generate with AI"). Old links land on the role banks list. */
export default function GenerateRedirect() {
  redirect("/console/banks");
}
