"use client";

import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, feeStatusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { useMySalaryHistory } from "@/lib/api/salaries";

export default function TeacherSalaryPage() {
  const { data: history = [], isLoading } = useMySalaryHistory();

  return (
    <div>
      <PageHeader title="My Salary" description="Your monthly payroll ledger and payment receipts." />

      <Card>
        <CardHeader>
          <CardTitle>Payroll History</CardTitle>
        </CardHeader>
        {isLoading ? (
          <p className="px-6 py-14 text-center text-sm text-muted">Loading salary history...</p>
        ) : history.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted">No salary records yet.</p>
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Month</Th>
                <Th>Amount</Th>
                <Th>Paid On</Th>
                <Th>Status</Th>
                <Th className="text-right">Receipt</Th>
              </tr>
            </THead>
            <tbody>
              {history.map((record) => (
                <Tr key={record.id}>
                  <Td className="font-medium">{record.month}</Td>
                  <Td className="font-semibold">PKR {record.amount.toLocaleString()}</Td>
                  <Td className="text-muted">{record.paidOn ?? "—"}</Td>
                  <Td>
                    <Badge tone={feeStatusTone(record.status)}>{record.status}</Badge>
                  </Td>
                  <Td className="text-right">
                    {record.status !== "Pending" && (
                      <Link href={`/teacher/salary/${record.id}`}>
                        <Button size="sm" variant="outline">
                          <Icon name="eye" size={13} />
                          View Receipt
                        </Button>
                      </Link>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
