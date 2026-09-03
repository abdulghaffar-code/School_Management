"use client";

import { useState } from "react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Icon, type IconName } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { useToast, Toast } from "@/components/ui/toast";
import { useBroadcasts, useSendBroadcast } from "@/lib/api/messaging";
import { ApiError } from "@/lib/api-client";
import { formatDisplayDate } from "@/lib/format";

const channels: { id: "SMS" | "WhatsApp" | "In App"; apiValue: "SMS" | "WHATSAPP" | "IN_APP"; label: string; icon: IconName }[] = [
  { id: "SMS", apiValue: "SMS", label: "SMS", icon: "message-circle" },
  { id: "WhatsApp", apiValue: "WHATSAPP", label: "WhatsApp", icon: "phone" },
  { id: "In App", apiValue: "IN_APP", label: "In App", icon: "bell" },
];

export function MessagingCenter({ recipientGroups }: { recipientGroups: string[] }) {
  const { data: history = [], isLoading } = useBroadcasts();
  const sendBroadcast = useSendBroadcast();
  const [recipientGroup, setRecipientGroup] = useState("");
  const [channel, setChannel] = useState<"SMS" | "WhatsApp" | "In App">("In App");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const { toast, showToast, dismiss } = useToast();

  const handleSend = async () => {
    if (!recipientGroup) {
      setError("Please select a target audience.");
      return;
    }
    if (!body.trim()) {
      setError("Please write a message before sending.");
      return;
    }
    setError("");
    const apiChannel = channels.find((c) => c.id === channel)!.apiValue;
    try {
      await sendBroadcast.mutateAsync({ recipientGroupLabel: recipientGroup, channel: apiChannel, body: body.trim() });
      showToast("Broadcast sent", "Your message has been delivered.");
      setBody("");
      setRecipientGroup("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to send this broadcast. Please try again.");
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Icon name="megaphone" size={18} className="text-brand-600" />
            Compose Broadcast
          </CardTitle>
        </CardHeader>
        <CardBody className="space-y-5">
          <Field label="Recipient Group">
            <Select value={recipientGroup} onChange={(e) => setRecipientGroup(e.target.value)}>
              <option value="" disabled>
                Select target audience...
              </option>
              {recipientGroups.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </Select>
          </Field>

          <div>
            <p className="mb-1.5 text-sm font-medium text-navy-900">Message Channel</p>
            <div className="grid grid-cols-3 gap-3">
              {channels.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setChannel(item.id)}
                  className={`flex flex-col items-center gap-2 rounded-lg border px-4 py-4 text-sm font-semibold ${
                    channel === item.id ? "border-brand-500 bg-brand-50 text-brand-700" : "border-border text-navy-900 hover:bg-slate-50"
                  }`}
                >
                  <Icon name={item.icon} size={18} />
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="text-sm font-medium text-navy-900">Message Body</p>
              <p className="text-xs text-muted">{body.length} / 500</p>
            </div>
            <Textarea
              placeholder="Type your broadcast message here..."
              maxLength={500}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="min-h-[140px]"
            />
          </div>

          {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}

          <Button className="w-full" onClick={handleSend} disabled={sendBroadcast.isPending}>
            <Icon name="send" size={15} />
            {sendBroadcast.isPending ? "Sending..." : "Send Broadcast Message"}
          </Button>
        </CardBody>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Icon name="history" size={18} className="text-brand-600" />
            Communication History
          </CardTitle>
        </CardHeader>
        {isLoading ? (
          <p className="px-6 py-14 text-center text-sm text-muted">Loading history...</p>
        ) : history.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted">No broadcasts sent yet.</p>
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Recipient Group</Th>
                <Th>Channel</Th>
                <Th>Status</Th>
                <Th className="text-right">Timestamp</Th>
              </tr>
            </THead>
            <tbody>
              {history.map((msg) => (
                <Tr key={msg.id}>
                  <Td className="font-medium">{msg.recipientGroup}</Td>
                  <Td className="text-muted">{msg.channel}</Td>
                  <Td>
                    <Badge tone={feeStatusTone(msg.status)}>{msg.status}</Badge>
                  </Td>
                  <Td className="text-right text-muted">{formatDisplayDate(msg.timestamp)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        <p className="border-t border-border px-6 py-4 text-sm text-muted">
          Showing {history.length} {history.length === 1 ? "entry" : "entries"}
        </p>
      </Card>

      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
