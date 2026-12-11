import * as React from "react";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";

export interface ChipProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "filter";
  icon?: React.ReactNode;
  onRemove?: () => void;
}

/** Chip = badge interativo, opcionalmente removível. */
export function Chip({
  variant = "default",
  icon,
  onRemove,
  children,
  className,
  ...props
}: ChipProps) {
  return (
    <span className={cn("hf-chip", variant === "filter" && "filter", className)} {...props}>
      {icon}
      {children}
      {onRemove && (
        <button
          type="button"
          className="hf-chip-close"
          onClick={onRemove}
          aria-label="Remover"
        >
          <Icon name="x" size={10} strokeWidth={2.5} />
        </button>
      )}
    </span>
  );
}
