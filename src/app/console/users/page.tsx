import { redirect } from "next/navigation";

// Staff roles were removed: there is one admin account, managed under /console/account.
export default function UsersPage() {
  redirect("/console/account");
}
