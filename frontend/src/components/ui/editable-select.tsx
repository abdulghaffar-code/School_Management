"use client";

import { useState } from "react";
import { Input } from "./form";
import { Select } from "./form";
import { Icon } from "./icon";

const CUSTOM_VALUE = "__custom__";

/** A select that swaps in place into a free text input the moment its
 * "add custom" option is chosen, instead of revealing a second field
 * elsewhere. Used anywhere a preset list needs a one off custom entry. */
export function EditableSelect({
  value,
  onChange,
  presets,
  selectPlaceholder = "Select an option",
  customOptionLabel = "Add custom option",
  customPlaceholder = "Type a custom value",
}: {
  value: string;
  onChange: (value: string) => void;
  presets: string[];
  selectPlaceholder?: string;
  customOptionLabel?: string;
  customPlaceholder?: string;
}) {
  const [customMode, setCustomMode] = useState(() => !!value && !presets.includes(value));

  if (customMode) {
    return (
      <div className="relative">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={customPlaceholder}
          className="pr-9"
          autoFocus
        />
        <button
          type="button"
          onClick={() => {
            setCustomMode(false);
            onChange("");
          }}
          title="Choose from the preset list instead"
          aria-label="Choose from the preset list instead"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-brand-600"
        >
          <Icon name="chevron-down" size={16} />
        </button>
      </div>
    );
  }

  return (
    <Select
      value={presets.includes(value) ? value : ""}
      onChange={(e) => {
        if (e.target.value === CUSTOM_VALUE) {
          setCustomMode(true);
          onChange("");
        } else {
          onChange(e.target.value);
        }
      }}
    >
      <option value="" disabled>
        {selectPlaceholder}
      </option>
      <option value={CUSTOM_VALUE}>{customOptionLabel}</option>
      {presets.map((preset) => (
        <option key={preset} value={preset}>
          {preset}
        </option>
      ))}
    </Select>
  );
}
