import { ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/card";

export default function Forbidden() {
  return (
    <Card className="mx-auto mt-10 max-w-md p-8 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold">Access restricted</h1>
      <p className="mt-2 text-sm text-slate-600">Your role does not have permission to view this page. Contact a System Admin if you need access.</p>
    </Card>
  );
}
