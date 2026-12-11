"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface ToggleOption<T extends string = string> {
  value: T;
  label?: React.ReactNode;
  icon?: React.ReactNode;
  title?: string;
}

export interface ToggleGroupProps<T extends string = string> {
  value: T;
  onValueChange: (value: T) => void;
  options: ToggleOption<T>[];
  className?: string;
  ariaLabel?: string;
}

/** Toggle group horizontal — segmented control compacto. */
export function ToggleGroup<T extends string>({
  value,
  onValueChange,
  options,
  className,
  ariaLabel,
}: ToggleGroupProps<T>) {
  return (
    <div className={cn("hf-toggle-group", className)} role="group" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          title={opt.title}
          className={cn("hf-toggle-item", value === opt.value && "active")}
          onClick={() => onValueChange(opt.value)}
        >
          {opt.icon}
          {opt.label}
        </button>
      ))}
    </div>
  );
}
