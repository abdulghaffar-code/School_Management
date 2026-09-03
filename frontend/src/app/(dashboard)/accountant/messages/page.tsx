import { PageHeader } from "@/components/layout/app-shell";
import { MessagingCenter } from "@/components/features/messaging-center";

const recipientGroups = ["Pending Fee Parents", "Overdue Fee Parents", "All Parents", "Finance Staff"];

export default function AccountantMessagesPage() {
  return (
    <div>
      <PageHeader title="Fee Reminders and Messages" description="Send fee reminders and financial notices." />
      <MessagingCenter recipientGroups={recipientGroups} />
    </div>
  );
}
