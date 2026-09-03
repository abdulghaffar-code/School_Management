"use client";

import { use } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { printCurrentPage } from "@/lib/export";
import { useMyFeeTransaction } from "@/lib/api/fees";
import { useMyChildren } from "@/lib/api/students";
import { FeeReceiptCard } from "@/components/features/fee-receipt-card";

export default function ParentFeeReceiptPage({ params }: { params: Promise<{ transactionId: string }> }) {
  const { transactionId } = use(params);
  const { data: children = [] } = useMyChildren();
  const { data: txn, isLoading } = useMyFeeTransaction(transactionId);
  // Safe to match on the fetched transaction's own studentId rather than
  // "the current child" — useMyFeeTransaction's ownership check already
  // guarantees txn.studentId is one of this parent's own children.
  const student = children.find((c) => c.id === txn?.studentId);

  if (isLoading) {
    return <p className="px-6 py-14 text-center text-sm text-muted">Loading receipt...</p>;
  }

  if (!txn) {
    return (
      <div>
        <PageHeader title="Receipt not found" description="This transaction record does not exist." />
        <EmptyState
          icon="wallet"
          title="No matching transaction"
          action={
            <Link href="/parent/fees">
              <Button>Back to Child Fees</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Fee Receipt"
        description="Official fee receipt for your records."
        showBack
        actions={
          <>
            <Button variant="outline" onClick={printCurrentPage}>
              <Icon name="printer" size={15} />
              Print Receipt
            </Button>
            <Button onClick={printCurrentPage}>
              <Icon name="download" size={15} />
              Download PDF
            </Button>
          </>
        }
      />

      <FeeReceiptCard txn={txn} student={student} />
    </div>
  );
}
