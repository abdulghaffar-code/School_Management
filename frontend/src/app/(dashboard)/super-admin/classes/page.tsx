"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form";
import { Icon } from "@/components/ui/icon";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { AddClassModal } from "@/components/features/add-class-modal";
import { useToast, Toast } from "@/components/ui/toast";
import { useClassSections, useArchiveClassSection, useDeleteClassSection } from "@/lib/api/classSections";
import { useActiveCampusFilter, useSession } from "@/lib/session";
import { ApiError } from "@/lib/api-client";
import { classLabel } from "@/lib/class-label";
import type { ClassSection } from "@/lib/types";

/** Every class card shows the same icon — the per-card icon cycle
 * (book/flask/pencil/chart) read as random noise rather than meaning
 * anything about the class itself. */
const CLASS_CARD_ICON = "book" as const;

type ViewMode = "grid" | "rows";

/** Which class sits at the top of the directory. Local-only (per browser),
 * since ordering is a personal viewing preference, not shared school data —
 * dragging a class up here doesn't move it for anyone else. */
const PINNED_CLASS_KEY = "classes.pinnedClassId";

function readPinnedClassId(): string | null {
  try {
    return localStorage.getItem(PINNED_CLASS_KEY);
  } catch {
    return null;
  }
}

export default function ClassesDirectoryPage() {
  const campusId = useActiveCampusFilter();
  const { user } = useSession();
  const isSuperAdmin = user?.role === "super_admin";
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "ARCHIVED">("ACTIVE");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  // Drag-and-drop reorder: the dragged card's id while a drag is active,
  // plus whether the current pointer would land on the top slot — used to
  // highlight the drop target.
  const [dragId, setDragId] = useState<string | null>(null);
  const [pinnedClassId, setPinnedClassId] = useState<string | null>(null);
  const { data: sections = [], isLoading, isError } = useClassSections({ campusId, status: statusFilter });
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClassSection | null>(null);
  const archiveSection = useArchiveClassSection();
  const deleteSection = useDeleteClassSection();
  const { toast, showToast, dismiss } = useToast();

  // Load the saved pinned class after mount — localStorage isn't available
  // during SSR, and reading it in state's initializer would desync the
  // server-rendered markup from the client's.
  useMemo(() => {
    setPinnedClassId(readPinnedClassId());
  }, []);

  const pinClass = (id: string) => {
    setPinnedClassId(id);
    try {
      localStorage.setItem(PINNED_CLASS_KEY, id);
    } catch {
      // Private-browsing storage quota — the pin just won't persist.
    }
  };

  // The pinned class always leads; everything else keeps the API's
  // grade/section order. A pinned class that's filtered out (archived,
  // other campus) simply doesn't render at the top.
  const orderedSections = useMemo(() => {
    if (!pinnedClassId) return sections;
    const pinned = sections.filter((s) => s.id === pinnedClassId);
    const rest = sections.filter((s) => s.id !== pinnedClassId);
    return [...pinned, ...rest];
  }, [sections, pinnedClassId]);

  const handleToggleArchive = async (section: ClassSection) => {
    try {
      const updated = await archiveSection.mutateAsync(section.id);
      showToast(
        updated.status === "Archived" ? "Class archived" : "Class restored",
        `${classLabel(section.grade, section.section)} is now ${updated.status.toLowerCase()}.`,
      );
    } catch (err) {
      showToast("Something went wrong", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  const handleDelete = async (section: ClassSection) => {
    try {
      await deleteSection.mutateAsync(section.id);
      showToast("Class permanently deleted", `${classLabel(section.grade, section.section)} has been removed.`);
    } catch (err) {
      showToast("Could not delete this class", err instanceof ApiError ? err.message : "Please try again.", "critical");
    }
  };

  const handleDropOnTop = () => {
    if (dragId) {
      pinClass(dragId);
      setDragId(null);
    }
  };

  const actionButtons = (section: ClassSection) => (
    <>
      <Button
        variant="outline"
        size="sm"
        className={viewMode === "grid" ? "flex-1" : ""}
        onClick={() => handleToggleArchive(section)}
        disabled={archiveSection.isPending}
      >
        <Icon name={section.status === "Archived" ? "refresh" : "trash"} size={14} />
        {section.status === "Archived" ? "Restore" : "Archive"}
      </Button>
      {isSuperAdmin && (
        <Button
          variant="outline"
          size="sm"
          className="text-critical hover:bg-critical/5"
          onClick={() => setDeleteTarget(section)}
          aria-label={`Permanently delete ${classLabel(section.grade, section.section)}`}
        >
          <Icon name="trash" size={14} />
        </Button>
      )}
    </>
  );

  return (
    <div>
      <PageHeader
        title="Classes Directory"
        description="Select a class to manage students, fee status, and enrollments"
        actions={
          <div className="flex items-center gap-3">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "ACTIVE" | "ARCHIVED")} className="sm:max-w-[160px]">
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
            {/* Boxes (grid) vs rows (list) view toggle. */}
            <div className="flex overflow-hidden rounded-lg border border-border" role="group" aria-label="View mode">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Show classes as boxes"
                aria-pressed={viewMode === "grid"}
                className={`px-2.5 py-2 ${viewMode === "grid" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"}`}
              >
                <Icon name="grid" size={15} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("rows")}
                aria-label="Show classes as rows"
                aria-pressed={viewMode === "rows"}
                className={`border-l border-border px-2.5 py-2 ${viewMode === "rows" ? "bg-brand-500 text-white" : "bg-white text-navy-900 hover:bg-slate-50"}`}
              >
                <Icon name="list-checks" size={15} />
              </button>
            </div>
            <Button onClick={() => setModalOpen(true)}>
              <Icon name="plus" size={15} />
              Add New Class
            </Button>
          </div>
        }
      />

      {isLoading && <p className="px-6 py-14 text-center text-sm text-muted">Loading classes...</p>}
      {isError && <p className="px-6 py-14 text-center text-sm text-critical">Could not load classes. Please refresh the page.</p>}
      {!isLoading && !isError && sections.length === 0 && (
        <p className="px-6 py-14 text-center text-sm text-muted">No {statusFilter === "ARCHIVED" ? "archived" : "active"} classes found.</p>
      )}
      {sections.length > 0 && (
        <p className="mb-4 flex items-center gap-1.5 text-xs text-muted">
          <Icon name="pin" size={12} />
          Drag any class to the top to pin it first — or click
          <button type="button" className="font-semibold text-brand-600 hover:text-brand-700" onClick={() => pinnedClassId && pinClass(pinnedClassId)}>
            unpin
          </button>
          {pinnedClassId && (
            <>
              {" "}
              (currently pinned: {orderedSections[0] ? classLabel(orderedSections[0].grade, orderedSections[0].section) : ""})
              <button
                type="button"
                className="font-semibold text-brand-600 hover:text-brand-700"
                onClick={() => {
                  try {
                    localStorage.removeItem(PINNED_CLASS_KEY);
                  } catch {
                    /* ignore */
                  }
                  setPinnedClassId(null);
                }}
              >
                clear pin
              </button>
            </>
          )}
        </p>
      )}

      {viewMode === "grid" ? (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {/* The top slot accepts a dragged card — dropping here pins that
              class to the top of the directory. */}
          <div
            onDragOver={(e) => {
              if (dragId) e.preventDefault();
            }}
            onDrop={handleDropOnTop}
            className={`flex min-h-[120px] items-center justify-center rounded-xl border-2 border-dashed text-center text-xs font-medium transition-colors ${
              dragId ? "border-brand-400 bg-brand-50/60 text-brand-700" : "border-border text-muted"
            }`}
          >
            {dragId ? "Drop here to pin this class first" : "Drag a class here to pin it first"}
          </div>
          {orderedSections.map((section) => (
            <Card
              key={section.id}
              draggable
              onDragStart={() => setDragId(section.id)}
              onDragEnd={() => setDragId(null)}
              className={`cursor-grab p-6 active:cursor-grabbing ${dragId === section.id ? "opacity-50" : ""} ${pinnedClassId === section.id ? "ring-2 ring-brand-400" : ""}`}
            >
              <div className="flex items-start justify-between">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-navy-900">
                  <Icon name={CLASS_CARD_ICON} size={20} />
                </span>
                <Icon name="pin" size={14} className="text-slate-300" aria-hidden />
              </div>
              <p className="mt-4 text-lg font-bold text-navy-900">{classLabel(section.grade, section.section)}</p>
              {section.subjectFocus && <p className="text-sm text-muted">{section.subjectFocus}</p>}
              <div className="mt-4 space-y-1.5 text-sm text-navy-900">
                <p className="flex items-center gap-2">
                  <Icon name="user-check" size={14} className="text-slate-400" />
                  {section.teacherName}
                </p>
                <p className="flex items-center gap-2">
                  <Icon name="users" size={14} className="text-slate-400" />
                  {section.studentsEnrolled} Students Enrolled
                </p>
              </div>
              <Link href={`/super-admin/classes/${section.id}`}>
                <Button className="mt-5 w-full">
                  Open Class
                  <Icon name="arrow-right" size={15} />
                </Button>
              </Link>
              <div className="mt-3 flex gap-2">{actionButtons(section)}</div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          {/* Row view's header cell doubles as the pin drop target. */}
          <div
            onDragOver={(e) => {
              if (dragId) e.preventDefault();
            }}
            onDrop={handleDropOnTop}
            className={`border-b border-border px-5 py-2.5 text-xs font-medium transition-colors ${
              dragId ? "bg-brand-50 text-brand-700" : "bg-slate-50 text-muted"
            }`}
          >
            {dragId ? "Drop here to pin this class first" : "Drag a class row onto this bar to pin it first"}
          </div>
          {orderedSections.map((section) => (
            <div
              key={section.id}
              draggable
              onDragStart={() => setDragId(section.id)}
              onDragEnd={() => setDragId(null)}
              className={`flex flex-wrap items-center gap-4 border-b border-border px-5 py-4 last:border-0 ${
                dragId === section.id ? "opacity-50" : ""
              } ${pinnedClassId === section.id ? "bg-brand-50/40" : ""}`}
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-navy-900">
                <Icon name={CLASS_CARD_ICON} size={18} />
              </span>
              <div className="min-w-[180px] flex-1">
                <p className="font-bold text-navy-900">{classLabel(section.grade, section.section)}</p>
                {section.subjectFocus && <p className="text-xs text-muted">{section.subjectFocus}</p>}
              </div>
              <p className="flex items-center gap-1.5 text-sm text-navy-900">
                <Icon name="user-check" size={14} className="text-slate-400" />
                {section.teacherName}
              </p>
              <p className="flex items-center gap-1.5 text-sm text-navy-900">
                <Icon name="users" size={14} className="text-slate-400" />
                {section.studentsEnrolled}
              </p>
              <Badge tone={section.status === "Active" ? "good" : "neutral"} dot>
                {section.status}
              </Badge>
              <Link href={`/super-admin/classes/${section.id}`}>
                <Button size="sm">
                  Open
                  <Icon name="arrow-right" size={13} />
                </Button>
              </Link>
              <div className="flex gap-2">{actionButtons(section)}</div>
            </div>
          ))}
        </Card>
      )}

      <AddClassModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={(section) => {
          showToast("Class created", `${classLabel(section.grade, section.section)} has been added.`);
        }}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
        title="Permanently delete class section"
        description={
          deleteTarget
            ? `This cannot be undone. ${classLabel(deleteTarget.grade, deleteTarget.section)} can only be deleted while completely empty — no students (of any status), timetable slots, or attendance history.`
            : undefined
        }
        confirmLabel="Delete Permanently"
      />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
