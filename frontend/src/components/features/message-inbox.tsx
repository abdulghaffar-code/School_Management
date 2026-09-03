"use client";

import { useState } from "react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Field, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useToast, Toast } from "@/components/ui/toast";
import { useMyInboxFeed, useSendContactMessage } from "@/lib/api/messaging";
import { ApiError } from "@/lib/api-client";
import { formatDisplayDate } from "@/lib/format";

export function MessageInbox() {
  const { rows, officeContact, isLoading } = useMyInboxFeed();
  const sendMessage = useSendContactMessage();
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const { toast, showToast, dismiss } = useToast();

  const handleSend = async () => {
    if (!officeContact) {
      setError("No school office contact is available right now.");
      return;
    }
    if (!body.trim()) {
      setError("Please write a message before sending.");
      return;
    }
    setError("");
    try {
      await sendMessage.mutateAsync({ recipientUserId: officeContact.userId, channel: "IN_APP", body: body.trim() });
      showToast("Message sent", "Your message has been delivered to the school office.");
      setBody("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to send the message. Please try again.");
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      <Card>
        <CardHeader>
          <CardTitle>Inbox</CardTitle>
        </CardHeader>
        {isLoading ? (
          <p className="px-6 py-14 text-center text-sm text-muted">Loading messages...</p>
        ) : rows.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted">No messages yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {rows.map((row) => (
              <div key={row.id} className="flex items-start gap-3 px-6 py-4">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-slate-200" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-sm font-bold text-navy-900">
                      {row.fromLabel}
                      {row.kind === "broadcast" && (
                        <Badge tone={row.status === "FAILED" ? "critical" : "info"}>Broadcast</Badge>
                      )}
                    </p>
                    <span className="shrink-0 text-xs text-muted">{formatDisplayDate(row.sentAt)}</span>
                  </div>
                  <p className="text-sm text-muted">{row.body}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Icon name="mail" size={17} className="text-brand-600" />
            Contact School Office
          </CardTitle>
        </CardHeader>
        <CardBody className="space-y-4">
          <Field label="Message">
            <Textarea placeholder="Write your message to the school office..." value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
          {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}
          <Button className="w-full" onClick={handleSend} disabled={sendMessage.isPending}>
            <Icon name="send" size={15} />
            {sendMessage.isPending ? "Sending..." : "Send Message"}
          </Button>
        </CardBody>
      </Card>

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
