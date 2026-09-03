import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { FeeStudentsTable } from "@/components/features/fee-students-table";

export default function AccountantFeeCollectionPage() {
  return (
    <div>
      <PageHeader
        title="Fee Collection"
        description="Track and collect fee payments across all classes."
        actions={
          <Button>
            <Icon name="megaphone" size={15} />
            Bulk Send Reminders
          </Button>
        }
      />
      <FeeStudentsTable />
    </div>
  );
}
