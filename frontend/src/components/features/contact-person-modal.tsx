"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { useSendContactMessage } from "@/lib/api/messaging";
import { ApiError } from "@/lib/api-client";

export function ContactPersonModal({
  open,
  onClose,
  recipientName,
  recipientRole,
  recipientUserId,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  recipientName: string;
  recipientRole: string;
  /** The recipient's real login account. When absent (no portal account
   * linked yet), sending is disabled — there is nowhere for the message to
   * be delivered. */
  recipientUserId?: string | null;
  onSent: () => void;
}) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const sendMessage = useSendContactMessage();

  const handleSend = async () => {
    if (!recipientUserId) {
      setError(`${recipientName} does not have a portal account to receive messages yet.`);
      return;
    }
    if (!message.trim()) {
      setError("Please write a message before sending.");
      return;
    }
    setError("");
    try {
      const body = subject.trim() ? `${subject.trim()}: ${message.trim()}` : message.trim();
      await sendMessage.mutateAsync({ recipientUserId, channel: "IN_APP", body });
      onSent();
      setSubject("");
      setMessage("");
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to send the message. Please try again.");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Contact ${recipientRole}`}
      description={`Send a direct message to ${recipientName}.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSend} disabled={sendMessage.isPending}>
            <Icon name="send" size={15} />
            {sendMessage.isPending ? "Sending..." : "Send Message"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Field label="Subject">
          <Input placeholder="e.g., Update on attendance" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label="Message" required>
          <Textarea
            placeholder={`Write your message to ${recipientName}...`}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="min-h-[140px]"
          />
        </Field>
        {error && <p className="rounded-lg bg-critical/5 px-3 py-2 text-sm font-medium text-critical">{error}</p>}
      </div>
    </Modal>
  );
}
