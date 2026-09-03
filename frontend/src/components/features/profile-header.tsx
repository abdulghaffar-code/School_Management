"use client";

import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { PillTabs } from "@/components/ui/pill-tabs";

export function ProfileHeader({
  photoSeed,
  name,
  idLabel,
  metaFields,
  contactLabel = "Contact",
  onContactClick,
  onEditClick,
  extraAction,
}: {
  photoSeed: string;
  name: string;
  idLabel: string;
  metaFields: { label: string; value: string }[];
  contactLabel?: string;
  onContactClick?: () => void;
  onEditClick?: () => void;
  /** An optional third action button, rendered between Contact and Edit
   * Profile — e.g. "Transfer Campus", shown only for roles allowed to use it. */
  extraAction?: { label: string; icon: IconName; onClick: () => void };
}) {
  return (
    <Card className="p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-5">
          <Avatar seed={photoSeed} size={72} />
          <div>
            <p className="text-2xl font-extrabold text-navy-900">{name}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
              <Icon name="id-card" size={14} />
              {idLabel}
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" size="sm" onClick={onContactClick}>
            <Icon name="mail" size={14} />
            {contactLabel}
          </Button>
          {extraAction && (
            <Button variant="outline" size="sm" onClick={extraAction.onClick}>
              <Icon name={extraAction.icon} size={14} />
              {extraAction.label}
            </Button>
          )}
          <Button variant="dark" size="sm" onClick={onEditClick}>
            <Icon name="pencil" size={14} />
            Edit Profile
          </Button>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-5 border-t border-border pt-5 sm:grid-cols-4">
        {metaFields.map((field) => (
          <div key={field.label}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{field.label}</p>
            <p className="mt-1 text-sm font-semibold text-navy-900">{field.value}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function ProfileTabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { label: string; value: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Card className="mt-5 p-4">
      <PillTabs options={tabs} value={value} onChange={onChange} />
    </Card>
  );
}
