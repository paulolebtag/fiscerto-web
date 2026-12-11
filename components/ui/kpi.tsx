import * as React from "react";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";

export interface KPIProps {
  label: React.ReactNode;
  value: React.ReactNode;
  delta?: React.ReactNode;
  deltaDirection?: "up" | "down" | "neutral";
  icon?: React.ReactNode;
  subtle?: React.ReactNode;
  className?: string;
}

/** Tile de KPI para dashboards fiscais — label, valor grande tabular, delta opcional. */
export function KPI({
  label,
  value,
  delta,
  deltaDirection = "up",
  icon,
  subtle,
  className,
}: KPIProps) {
  return (
    <div className={cn("hf-kpi", className)}>
      <div className="hf-kpi-label">
        {icon}
        {label}
      </div>
      <div className="hf-kpi-value">{value}</div>
      {(delta || subtle) && (
        <div
          className={cn(
            "hf-kpi-delta",
            deltaDirection === "up" && "up",
            deltaDirection === "down" && "down"
          )}
        >
          {delta && (
            <>
              <Icon
                name={deltaDirection === "up" ? "trendUp" : "trendDown"}
                size={11}
              />
              <span>{delta}</span>
            </>
          )}
          {subtle && <span className="text-muted-foreground">{subtle}</span>}
        </div>
      )}
    </div>
  );
}
