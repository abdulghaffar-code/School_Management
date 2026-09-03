import { PageHeader } from "@/components/layout/app-shell";
import { MessagingCenter } from "@/components/features/messaging-center";

const recipientGroups = ["My Students", "My Students' Parents", "Homeroom Class", "Department Staff"];

export default function TeacherMessagesPage() {
  return (
    <div>
      <PageHeader title="Messages" description="Send updates to your students and their parents." />
      <MessagingCenter recipientGroups={recipientGroups} />
    </div>
  );
}
