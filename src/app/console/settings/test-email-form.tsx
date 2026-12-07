"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FormAlert, Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { sendTestEmail } from "./actions";

export function TestEmailForm({ ready }: { ready: boolean }) {
  const [state, action] = useActionState(sendTestEmail, {});
  return (
    <Card className="mt-6">
      <CardHeader title="Send a test e-mail" description="Checks the SES login and sends one message now. Leave empty to send it to yourself." />
      <CardBody>
        <form action={action} className="space-y-3">
          {state.error && <FormAlert>{state.error}</FormAlert>}
          {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
          <div className="flex flex-wrap gap-2">
            <Input name="testTo" type="email" placeholder="you@example.com" className="max-w-sm" aria-label="Send test to" />
            <SubmitButton variant="outline" pendingText="Sending…" disabled={!ready}>
              <Send className="h-4 w-4" /> Send test e-mail
            </SubmitButton>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
