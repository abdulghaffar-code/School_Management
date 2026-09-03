"use client";

import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Icon, type IconName } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { useAlerts, useActivityFeed } from "@/lib/api/dashboard";
import { useMyInboxFeed } from "@/lib/api/messaging";
import { useActiveCampusFilter, useSession } from "@/lib/session";
import { formatDisplayDate } from "@/lib/format";

interface FeedRow {
  id: string;
  icon: IconName;
  tone: "good" | "warning" | "critical" | "info" | "neutral";
  title: string;
  detail: string;
  time: string;
  href?: string;
  typeLabel: string;
}

const CHANNEL_ICON: Record<string, IconName> = { SMS: "message-circle", WHATSAPP: "message-circle", IN_APP: "bell" };

/** Composes every existing, already-derivable "something happened" source
 * into one page — deliberately no new stored Notification model (see
 * alerts.service.js's own design note: don't store what's derivable).
 * Super Admin gets Alerts (overdue fees, failed deliveries) + the campus
 * Activity feed on top of their own Inbox/Broadcasts; every other role
 * just gets their own Inbox + Broadcast deliveries. */
export function NotificationsPageContent() {
  const { user } = useSession();
  const isSuperAdmin = user?.role === "super_admin";
  const campusId = useActiveCampusFilter();

  const { data: alerts = [], isLoading: alertsLoading } = useAlerts(isSuperAdmin ? campusId : undefined);
  const { data: activity = [], isLoading: activityLoading } = useActivityFeed(isSuperAdmin ? campusId : undefined);
  const { rows: inboxFeedRows, isLoading: inboxFeedLoading } = useMyInboxFeed();

  const isLoading = (isSuperAdmin && (alertsLoading || activityLoading)) || inboxFeedLoading;

  const rows: FeedRow[] = [];

  if (isSuperAdmin) {
    for (const a of alerts) {
      rows.push({
        id: `alert-${a.id}`,
        icon: a.type === "FEE_OVERDUE" ? "wallet" : "alert-triangle",
        tone: a.severity === "high" ? "critical" : "warning",
        title: a.title,
        detail: a.detail,
        time: formatDisplayDate(a.createdAt),
        typeLabel: "Alert",
      });
    }
    for (const entry of activity) {
      rows.push({
        id: `activity-${entry.id}`,
        icon: (entry.icon as IconName) || "bell",
        tone: entry.status === "Failed" ? "critical" : "neutral",
        title: entry.title,
        detail: entry.detail,
        time: entry.time,
        href: entry.href,
        typeLabel: "Activity",
      });
    }
  }

  for (const row of inboxFeedRows) {
    rows.push({
      id: row.id,
      icon: row.kind === "broadcast" ? (CHANNEL_ICON[row.channel] ?? "bell") : "mail",
      tone: row.status === "FAILED" ? "critical" : "info",
      title: row.kind === "broadcast" ? row.fromLabel : `Message from ${row.fromLabel}`,
      detail: row.body,
      time: formatDisplayDate(row.sentAt),
      typeLabel: row.kind === "broadcast" ? "Broadcast" : "Message",
    });
  }

  rows.sort((a, b) => (a.time < b.time ? 1 : -1));

  return (
    <div>
      <PageHeader
        title="Notifications"
        description={isSuperAdmin ? "Alerts, activity, messages, and broadcasts in one place." : "Messages and broadcasts sent to you."}
      />

      {isLoading && <p className="px-6 py-14 text-center text-sm text-muted">Loading notifications...</p>}

      {!isLoading && rows.length === 0 && (
        <EmptyState icon="bell" title="Nothing to show yet" description="You're all caught up — new alerts, messages, and broadcasts will appear here." />
      )}

      {!isLoading && rows.length > 0 && (
        <div className="space-y-3">
          {rows.map((row) => {
            const content = (
              <Card className="flex items-start gap-4 p-4 hover:border-brand-300">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-navy-900">
                  <Icon name={row.icon} size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-semibold text-navy-900">{row.title}</p>
                    <Badge tone={row.tone}>{row.typeLabel}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted">{row.detail}</p>
                  <p className="mt-1.5 text-xs text-muted">{row.time}</p>
                </div>
              </Card>
            );
            return row.href ? (
              <Link key={row.id} href={row.href} className="block">
                {content}
              </Link>
            ) : (
              <div key={row.id}>{content}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
