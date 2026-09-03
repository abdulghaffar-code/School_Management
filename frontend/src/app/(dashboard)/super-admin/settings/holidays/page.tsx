"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/app-shell";
import { SettingsTabs } from "@/components/features/settings-tabs";
import { Card, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Table, THead, Th, Tr, Td } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateCompact } from "@/components/ui/date-picker";
import { useToast, Toast } from "@/components/ui/toast";
import { useHolidays } from "@/lib/api/holidays";
import { HolidayModal } from "@/components/features/holiday-modal";
import type { Holiday } from "@/lib/types";

function weekdayLabel(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "long" });
}

function isPast(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date < today;
}

export default function HolidaysSettingsPage() {
  const { data: holidays = [], isLoading } = useHolidays();
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Holiday | null>(null);
  const { toast, showToast, dismiss } = useToast();

  const openAdd = () => {
    setEditTarget(null);
    setModalOpen(true);
  };
  const openEdit = (holiday: Holiday) => {
    setEditTarget(holiday);
    setModalOpen(true);
  };

  return (
    <div>
      <SettingsTabs />
      <PageHeader
        title="Holidays"
        description="Mark specific calendar dates as holidays. Attendance cannot be marked for students or teachers on a holiday, or on a day that isn't a working day."
        actions={
          <Button onClick={openAdd}>
            <Icon name="plus" size={15} />
            Add Holiday
          </Button>
        }
      />

      <Card>
        <div className="flex items-center justify-between border-b border-border px-6 py-5">
          <CardTitle>Holiday Calendar</CardTitle>
        </div>
        {isLoading ? (
          <p className="px-6 py-14 text-center text-sm text-muted">Loading holidays...</p>
        ) : holidays.length === 0 ? (
          <EmptyState
            icon="calendar-check"
            title="No holidays added yet"
            description="Add a holiday to block attendance marking on that date."
            action={
              <Button onClick={openAdd}>
                <Icon name="plus" size={15} />
                Add Holiday
              </Button>
            }
          />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th>Date</Th>
                <Th>Day</Th>
                <Th>Holiday</Th>
                <Th>Description</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </THead>
            <tbody>
              {holidays.map((holiday) => (
                <Tr key={holiday.id} className={isPast(holiday.date) ? "opacity-50" : ""}>
                  <Td className="font-semibold">{formatDateCompact(holiday.date)}</Td>
                  <Td className="text-muted">{weekdayLabel(holiday.date)}</Td>
                  <Td className="font-medium">{holiday.name}</Td>
                  <Td className="text-muted">{holiday.description || "—"}</Td>
                  <Td className="text-right">
                    <Button variant="outline" size="sm" onClick={() => openEdit(holiday)}>
                      <Icon name="pencil" size={13} />
                      Edit
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <HolidayModal
        open={modalOpen}
        holiday={editTarget}
        onClose={() => setModalOpen(false)}
        onSaved={(name) => showToast(editTarget ? "Holiday updated" : "Holiday added", `${name} has been saved to the holiday calendar.`)}
        onRemoved={(name) => showToast("Holiday removed", `${name} has been removed from the holiday calendar.`)}
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
