"use client";

import { useEffect, useMemo, useState } from "react";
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
import { useClassSections, useArchiveClassSection, useDeleteClassSection, useReorderClassSections } from "@/lib/api/classSections";
import { useActiveCampusFilter, useSession } from "@/lib/session";
import { ApiError } from "@/lib/api-client";
import { classLabel } from "@/lib/class-label";
import { usePersistentViewMode } from "@/lib/view-mode";
import type { ClassSection } from "@/lib/types";

/** Every class card shows the same icon — the per-card icon cycle
 * (book/flask/pencil/chart) read as random noise rather than meaning
 * anything about the class itself. */
const CLASS_CARD_ICON = "book" as const;

type ViewMode = "grid" | "rows";

/** While a drag is active, hovering near the top or bottom viewport edge
 * scrolls the page in that direction — HTML5 drag-and-drop doesn't do this
 * on its own, so a long class list was unreachable mid-drag (you couldn't
 * carry a box/row to classes that were off-screen). */
function useEdgeAutoScroll(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let lastClientY = 0;
    const EDGE = 90; // px from the edge where scrolling starts
    const MAX_SPEED = 18; // px per frame at the very edge
    const onDragOver = (event: DragEvent) => {
      lastClientY = event.clientY;
    };
    const tick = () => {
      const distanceToTop = lastClientY;
      const distanceToBottom = window.innerHeight - lastClientY;
      if (distanceToTop < EDGE) {
        window.scrollBy(0, -MAX_SPEED * (1 - distanceToTop / EDGE));
      } else if (distanceToBottom < EDGE) {
        window.scrollBy(0, MAX_SPEED * (1 - distanceToBottom / EDGE));
      }
      raf = requestAnimationFrame(tick);
    };
    document.addEventListener("dragover", onDragOver);
    raf = requestAnimationFrame(tick);
    return () => {
      document.removeEventListener("dragover", onDragOver);
      cancelAnimationFrame(raf);
    };
  }, [active]);
}

export default function ClassesDirectoryPage() {
  const campusId = useActiveCampusFilter();
  const { user } = useSession();
  const isSuperAdmin = user?.role === "super_admin";
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "ARCHIVED">("ACTIVE");
  // Persisted — a refresh keeps whichever view (boxes/rows) was last used.
  const [viewMode, setViewMode] = usePersistentViewMode("classes");
  // The dragged card's id while a drag is active.
  const [dragId, setDragId] = useState<string | null>(null);
  // Optimistic local ordering while dragging (ids in display sequence);
  // null = use the server's order as-is. On drop the order is persisted
  // campus-wide, so every user and every class picker sees this sequence.
  const [classOrder, setClassOrder] = useState<string[] | null>(null);
  const { data: sections = [], isLoading, isError } = useClassSections({ campusId, status: statusFilter });
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClassSection | null>(null);
  const archiveSection = useArchiveClassSection();
  const deleteSection = useDeleteClassSection();
  const reorderSections = useReorderClassSections();
  const { toast, showToast, dismiss } = useToast();
  useEdgeAutoScroll(!!dragId);

  // The API already returns classes in the saved displayOrder — this only
  // applies the in-flight drag arrangement on top of it.
  const orderedSections = useMemo(() => {
    if (!classOrder) return sections;
    const rank = new Map(classOrder.map((id, index) => [id, index]));
    return [...sections].sort((a, b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER));
  }, [sections, classOrder]);

  /** Live reorder while dragging: hovering another card moves the dragged
   * class to that card's slot immediately — up means up, down means down —
   * so the list is already in its final arrangement at drop time. */
  const handleDragOverCard = (event: React.DragEvent, targetId: string) => {
    if (!dragId || dragId === targetId) return;
    event.preventDefault();
    setClassOrder((prev) => {
      const current = prev ?? sections.map((s) => s.id);
      const from = current.indexOf(dragId);
      const to = current.indexOf(targetId);
      if (from === -1 || to === -1 || from === to) return prev;
      const next = [...current];
      next.splice(from, 1);
      next.splice(to, 0, dragId);
      return next;
    });
  };

  const handleDragEnd = () => {
    if (classOrder && classOrder.length > 1) {
      reorderSections.mutate(classOrder, {
        onError: (err) => showToast("Could not save the new order", err instanceof ApiError ? err.message : "Please try again.", "critical"),
      });
    }
    setDragId(null);
  };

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
            {/* Boxes (grid) vs rows (list) view toggle — sits left of the
                Active/Archived filter. */}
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
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "ACTIVE" | "ARCHIVED")} className="sm:max-w-[160px]">
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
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
      {sections.length > 1 && (
        <p className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <Icon name="pin" size={12} />
          Drag any class above or below another to rearrange it — the order is saved for everyone and followed across the site.
        </p>
      )}

      {viewMode === "grid" ? (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {orderedSections.map((section) => (
            <Card
              key={section.id}
              draggable
              onDragStart={() => setDragId(section.id)}
              onDragOver={(e) => handleDragOverCard(e, section.id)}
              onDragEnd={handleDragEnd}
              className={`cursor-grab p-6 active:cursor-grabbing ${dragId === section.id ? "opacity-50" : ""}`}
            >
              <div className="flex items-start justify-between">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-navy-900">
                  <Icon name={CLASS_CARD_ICON} size={20} />
                </span>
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
                  {section.capacity
                    ? `${section.studentsEnrolled} / ${section.capacity} Students Enrolled`
                    : `${section.studentsEnrolled} Students Enrolled`}
                </p>
                {section.capacity && (
                  <p className="flex items-center gap-2 text-xs text-muted">
                    <Icon name="users" size={12} className="text-slate-400" />
                    Capacity {section.capacity} — {Math.max(section.capacity - section.studentsEnrolled, 0)}
                    {section.capacity - section.studentsEnrolled === 1 ? " seat" : " seats"} left
                  </p>
                )}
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
          {orderedSections.map((section) => (
            <div
              key={section.id}
              draggable
              onDragStart={() => setDragId(section.id)}
              onDragOver={(e) => handleDragOverCard(e, section.id)}
              onDragEnd={handleDragEnd}
              className={`flex flex-wrap items-center gap-4 border-b border-border px-5 py-4 last:border-0 ${
                dragId === section.id ? "opacity-50" : ""
              } cursor-grab active:cursor-grabbing`}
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
                {section.capacity ? `${section.studentsEnrolled}/${section.capacity}` : section.studentsEnrolled}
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
