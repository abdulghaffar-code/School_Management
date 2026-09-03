import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "../api-client";

export function useSendContactMessage() {
  return useMutation({
    mutationFn: (input: { recipientUserId: string; channel: "SMS" | "WHATSAPP" | "IN_APP"; body: string; aboutStudentId?: string; aboutTeacherId?: string }) =>
      apiFetch("/messaging/contact", { method: "POST", body: input }),
  });
}

interface ApiBroadcast {
  id: string;
  recipientGroup: string;
  channel: "SMS" | "WHATSAPP" | "IN_APP";
  body: string;
  sentAt: string;
  status: "DELIVERED" | "PENDING" | "FAILED";
  recipientCount: number;
  deliveredCount: number;
  failedCount: number;
}

const CHANNEL_LABEL: Record<ApiBroadcast["channel"], string> = { SMS: "SMS", WHATSAPP: "WhatsApp", IN_APP: "In App" };
const STATUS_LABEL: Record<ApiBroadcast["status"], string> = { DELIVERED: "Delivered", PENDING: "Pending", FAILED: "Failed" };

export function useBroadcasts() {
  return useQuery({
    queryKey: ["broadcasts"],
    queryFn: () =>
      apiFetch<ApiBroadcast[]>("/messaging/broadcasts", { query: { pageSize: 50 } }).then((rows) =>
        rows.map((r) => ({
          id: r.id,
          recipientGroup: r.recipientGroup,
          channel: CHANNEL_LABEL[r.channel],
          status: STATUS_LABEL[r.status],
          timestamp: r.sentAt,
        })),
      ),
  });
}

export function useSendBroadcast() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { recipientGroupLabel: string; channel: "SMS" | "WHATSAPP" | "IN_APP"; body: string }) =>
      apiFetch<ApiBroadcast>("/messaging/broadcasts", { method: "POST", body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["broadcasts"] }),
  });
}

export interface InboxMessage {
  id: string;
  fromName: string;
  fromRole: string;
  body: string;
  channel: "SMS" | "WHATSAPP" | "IN_APP";
  status: "DELIVERED" | "PENDING" | "FAILED";
  sentAt: string;
}

export interface OfficeContact {
  userId: string;
  name: string;
  role: string;
}

/** A student/parent's received 1:1 messages, plus who "the school office"
 * resolves to for the reply box — self-service, no module permission
 * gate (see backend messaging.routes.js). */
export function useInbox() {
  return useQuery({
    queryKey: ["messaging", "inbox"],
    queryFn: () => apiFetch<{ messages: InboxMessage[]; officeContact: OfficeContact | null }>("/messaging/inbox"),
  });
}

export interface MyBroadcastDelivery {
  id: string;
  broadcastId: string;
  recipientGroupLabel: string;
  body: string;
  channel: "SMS" | "WHATSAPP" | "IN_APP";
  status: "PENDING" | "DELIVERED" | "FAILED";
  deliveredAt: string | null;
  sentAt: string;
}

/** Every broadcast (campus-wide/department announcement) actually
 * delivered to the current user — self-service, feeds the Notifications
 * page alongside the 1:1 Inbox above. */
export function useMyBroadcasts() {
  return useQuery({
    queryKey: ["messaging", "my-broadcasts"],
    queryFn: () => apiFetch<MyBroadcastDelivery[]>("/messaging/my-broadcasts"),
  });
}

export interface InboxFeedRow {
  id: string;
  kind: "message" | "broadcast";
  fromLabel: string;
  body: string;
  channel: "SMS" | "WHATSAPP" | "IN_APP";
  status: "PENDING" | "DELIVERED" | "FAILED";
  sentAt: string;
}

/**
 * A user's full received-messages picture — direct 1:1 Inbox messages AND
 * broadcast deliveries, merged and sorted newest-first. Both underlying
 * endpoints (useInbox, useMyBroadcasts) already existed and already
 * worked; the bug this fixes was that message-inbox.tsx only ever
 * rendered the 1:1 half, so a parent/student who received a broadcast
 * (the primary way staff communicate) saw "No messages yet" on their own
 * Messages page despite it having actually been delivered. One shared
 * hook so message-inbox.tsx and notifications-content.tsx can't drift
 * apart on this again.
 */
export function useMyInboxFeed() {
  const inboxQuery = useInbox();
  const broadcastsQuery = useMyBroadcasts();

  const messageRows: InboxFeedRow[] = (inboxQuery.data?.messages ?? []).map((m) => ({
    id: `message-${m.id}`,
    kind: "message",
    fromLabel: m.fromRole ? `${m.fromName} (${m.fromRole})` : m.fromName,
    body: m.body,
    channel: m.channel,
    status: m.status,
    sentAt: m.sentAt,
  }));

  const broadcastRows: InboxFeedRow[] = (broadcastsQuery.data ?? []).map((b) => ({
    id: `broadcast-${b.id}`,
    kind: "broadcast",
    fromLabel: `Broadcast: ${b.recipientGroupLabel}`,
    body: b.body,
    channel: b.channel,
    status: b.status,
    sentAt: b.sentAt,
  }));

  const rows = [...messageRows, ...broadcastRows].sort((a, b) => (a.sentAt < b.sentAt ? 1 : -1));

  return {
    rows,
    officeContact: inboxQuery.data?.officeContact ?? null,
    isLoading: inboxQuery.isLoading || broadcastsQuery.isLoading,
  };
}
