import * as React from "react";
import { cn } from "@/lib/utils";

export interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  value?: number;
  tone?: "primary" | "success" | "warning" | "danger";
  indeterminate?: boolean;
}

/** Barra de progresso linear. */
export function Progress({
  value = 0,
  tone = "primary",
  indeterminate = false,
  className,
  ...props
}: ProgressProps) {
  return (
    <div
      className={cn(
        "hf-progress",
        tone !== "primary" && tone,
        indeterminate && "indeterminate",
        className
      )}
      {...props}
    >
      <div
        className="hf-progress-fill"
        style={{
          width: indeterminate ? undefined : `${Math.min(100, Math.max(0, value))}%`,
        }}
      />
    </div>
  );
}
