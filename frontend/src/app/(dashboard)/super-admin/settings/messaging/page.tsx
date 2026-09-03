import { PageHeader } from "@/components/layout/app-shell";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { MessagingCenter } from "@/components/features/messaging-center";

// Must match the audiences messaging.service.js's resolveRecipientUserIds
// actually knows how to resolve — anything else 400s server-side.
const recipientGroups = ["All Staff", "Finance Staff", "All Parents", "Pending Fee Parents", "Overdue Fee Parents"];

export default function MessageSetupPage() {
  return (
    <div>
      <SettingsTabs />
      <PageHeader title="Messaging and Communication Center" description="Manage global broadcasts and track communication history." />
      <MessagingCenter recipientGroups={recipientGroups} />
    </div>
  );
}
