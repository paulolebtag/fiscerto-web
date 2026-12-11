import * as React from "react";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";

export interface StepItem {
  label: React.ReactNode;
}

export interface StepperProps extends React.HTMLAttributes<HTMLDivElement> {
  steps: StepItem[];
  current?: number;
}

/** Stepper horizontal — use em wizards / forms multi-etapas. */
export function Stepper({ steps, current = 0, className, ...props }: StepperProps) {
  return (
    <div className={cn("hf-stepper", className)} {...props}>
      {steps.map((s, i) => {
        const state = i < current ? "done" : i === current ? "active" : undefined;
        return (
          <React.Fragment key={i}>
            <div className={cn("hf-step", state)}>
              <span className="hf-step-circle">
                {state === "done" ? (
                  <Icon name="check" size={11} strokeWidth={3} />
                ) : (
                  i + 1
                )}
              </span>
              <span className="hf-step-label">{s.label}</span>
            </div>
            {i < steps.length - 1 && <div className="hf-step-line" />}
          </React.Fragment>
        );
      })}
    </div>
  );
}
