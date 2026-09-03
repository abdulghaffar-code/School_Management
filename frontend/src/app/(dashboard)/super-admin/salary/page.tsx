import { PageHeader } from "@/components/layout/app-shell";
import { SalaryManagement } from "@/components/features/salary-management";

export default function SuperAdminSalaryPage() {
  return (
    <div>
      <PageHeader
        title="Salary Management"
        description="Assign monthly salaries and track disbursement for teaching staff across the institution."
      />
      <SalaryManagement />
    </div>
  );
}
