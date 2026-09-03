import { PageHeader } from "@/components/layout/app-shell";
import { SalaryManagement } from "@/components/features/salary-management";

export default function AccountantSalaryPage() {
  return (
    <div>
      <PageHeader
        title="Salary Disbursement"
        description="Assign monthly salaries and record payroll payments for teaching staff."
      />
      <SalaryManagement />
    </div>
  );
}
