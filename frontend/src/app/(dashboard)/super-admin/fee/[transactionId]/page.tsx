"use client";

import { use, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast, Toast } from "@/components/ui/toast";
import { printCurrentPage } from "@/lib/export";
import { useTransaction, useReverseTransaction } from "@/lib/api/fees";
import { useStudent } from "@/lib/api/students";
import { ApiError } from "@/lib/api-client";
import { FeeReceiptCard } from "@/components/features/fee-receipt-card";

export default function FeeReceiptPage({ params }: { params: Promise<{ transactionId: string }> }) {
  const { transactionId } = use(params);
  const { data: txn, isLoading } = useTransaction(transactionId);
  const { data: student } = useStudent(txn?.studentId ?? null);
  const reverseTransaction = useReverseTransaction();
  const [confirmReverseOpen, setConfirmReverseOpen] = useState(false);
  const { toast, showToast, dismiss } = useToast();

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
            <Link href="/super-admin/fee">
              <Button>Back to Fee Management</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const handleReverse = async () => {
    try {
      await reverseTransaction.mutateAsync(txn.id);
      showToast("Transaction reversed", "A linked reversal entry has been recorded.");
      setConfirmReverseOpen(false);
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  return (
    <div>
      <PageHeader
        title="Transaction Detail"
        description="Official fee receipt for institutional records."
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
            {txn.status === "Success" && (
              <Button variant="outline" onClick={() => setConfirmReverseOpen(true)} className="text-critical">
                <Icon name="refresh" size={15} />
                Reverse Transaction
              </Button>
            )}
          </>
        }
      />

      <FeeReceiptCard txn={txn} student={student} />

      <ConfirmDialog
        open={confirmReverseOpen}
        onClose={() => setConfirmReverseOpen(false)}
        onConfirm={handleReverse}
        title="Reverse this transaction"
        description={`This will mark the transaction as reversed and create a linked reversal entry. ${txn.studentName}'s fee balance will be recalculated. This cannot be undone.`}
        confirmLabel={reverseTransaction.isPending ? "Reversing..." : "Reverse Transaction"}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
