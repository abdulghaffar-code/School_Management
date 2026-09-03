import { PageHeader } from "@/components/layout/app-shell";
import { MessageInbox } from "@/components/features/message-inbox";

export default function StudentMessagesPage() {
  return (
    <div>
      <PageHeader title="Messages" description="Notices from your school and a direct line to the office." />
      <MessageInbox />
    </div>
  );
}
