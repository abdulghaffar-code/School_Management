"use client";

import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { useMyChildren, useEffectiveFee } from "@/lib/api/students";
import { useStudentFeeHistory, useMyFeeTransactions } from "@/lib/api/fees";
import { formatDisplayDate } from "@/lib/format";

export default function ParentFeesPage() {
  const { data: children = [], isLoading } = useMyChildren();
  const child = children[0];
  const { data: effectiveFee } = useEffectiveFee(child?.id ?? null);
  const { data: history = [], isLoading: historyLoading } = useStudentFeeHistory(child?.id ?? null);
  const { data: transactions = [], isLoading: transactionsLoading } = useMyFeeTransactions(child?.id);
  const currentMonth = history.at(-1);

  return (
    <div>
      <PageHeader title="Child Fees" description={child ? `Fee status and payment history for ${child.name}.` : "Fee status and payment history."} />

      {isLoading ? (
        <p className="px-6 py-14 text-center text-sm text-muted">Loading...</p>
      ) : !child ? (
        <p className="px-6 py-14 text-center text-sm text-muted">No student record is linked to your account yet.</p>
      ) : (
        <>
          <Card className="p-6">
            <p className="text-sm text-muted">Current Fee Status</p>
            <Badge tone={feeStatusTone(child.feeStatus)} className="mt-2">
              {child.feeStatus}
            </Badge>
            <p className="mt-3 text-2xl font-bold text-navy-900">PKR {(currentMonth?.amount ?? effectiveFee?.total ?? 0).toFixed(2)}</p>
            <p className="text-xs text-muted">{currentMonth ? `Due for ${currentMonth.month}` : "Total due this month"}</p>
            <p className="mt-3 text-xs text-muted">
              To arrange payment or query a charge, use the Messages page to contact the school office.
            </p>
          </Card>

          <Card className="mt-5">
            <CardHeader>
              <CardTitle>Payment History</CardTitle>
            </CardHeader>
            {historyLoading ? (
              <p className="px-6 py-14 text-center text-sm text-muted">Loading payment history...</p>
            ) : history.length === 0 ? (
              <p className="px-6 py-14 text-center text-sm text-muted">No fee records yet.</p>
            ) : (
              <Table>
                <THead>
                  <tr>
                    <Th>Month</Th>
                    <Th>Amount</Th>
                    <Th>Paid On</Th>
                    <Th>Method</Th>
                    <Th>Status</Th>
                  </tr>
                </THead>
                <tbody>
                  {history.map((record) => (
                    <Tr key={record.month}>
                      <Td className="font-medium">{record.month}</Td>
                      <Td className="font-semibold">PKR {record.amount.toLocaleString()}</Td>
                      <Td className="text-muted">{record.paidOn ?? "—"}</Td>
                      <Td className="text-muted">{record.method ?? "—"}</Td>
                      <Td>
                        <Badge tone={feeStatusTone(record.status)}>{record.status}</Badge>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          <Card className="mt-5">
            <CardHeader>
              <CardTitle>Recent Receipts</CardTitle>
            </CardHeader>
            {transactionsLoading ? (
              <p className="px-6 py-14 text-center text-sm text-muted">Loading receipts...</p>
            ) : transactions.length === 0 ? (
              <p className="px-6 py-14 text-center text-sm text-muted">No payments recorded yet.</p>
            ) : (
              <Table>
                <THead>
                  <tr>
                    <Th>Transaction ID</Th>
                    <Th>Date</Th>
                    <Th>Amount</Th>
                    <Th>Method</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Receipt</Th>
                  </tr>
                </THead>
                <tbody>
                  {transactions.map((txn) => (
                    <Tr key={txn.id}>
                      <Td className="font-medium">{txn.displayId}</Td>
                      <Td className="text-muted">{formatDisplayDate(txn.date)}</Td>
                      <Td className="font-semibold">PKR {txn.amount.toLocaleString()}</Td>
                      <Td className="text-muted">{txn.method.replace("_", " ")}</Td>
                      <Td>
                        <Badge tone={feeStatusTone(txn.status)}>{txn.status}</Badge>
                      </Td>
                      <Td className="text-right">
                        <Link href={`/parent/fees/${txn.id}`}>
                          <Button size="sm" variant="outline">
                            <Icon name="eye" size={13} />
                            View Receipt
                          </Button>
                        </Link>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
