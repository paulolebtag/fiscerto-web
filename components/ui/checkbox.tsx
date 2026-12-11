"use client";

import * as React from "react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";

/**
 * Checkbox acessível baseado em Radix.
 *
 * Para layouts com label+hint, use o helper <CheckboxField/>.
 */
function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer size-4 shrink-0 rounded-[3px] border-[1.5px] border-[var(--border-strong)] bg-[var(--bg-surface)] outline-none transition-colors",
        "hover:border-[var(--primary-500)]",
        "focus-visible:shadow-[var(--shadow-focus)]",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "data-[state=checked]:bg-[var(--primary-600)] data-[state=checked]:border-[var(--primary-600)] data-[state=checked]:text-white",
        "data-[state=indeterminate]:bg-[var(--primary-600)] data-[state=indeterminate]:border-[var(--primary-600)] data-[state=indeterminate]:text-white",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
        {props.checked === "indeterminate" ? (
          <Icon name="minus" size={10} strokeWidth={3} />
        ) : (
          <Icon name="check" size={10} strokeWidth={3} />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

/** Field wrapper que combina Checkbox + label + hint, padrão do DS. */
export interface CheckboxFieldProps
  extends React.ComponentProps<typeof CheckboxPrimitive.Root> {
  label?: React.ReactNode;
  hint?: React.ReactNode;
}

function CheckboxField({ label, hint, id, className, ...props }: CheckboxFieldProps) {
  const autoId = React.useId();
  const checkboxId = id ?? autoId;
  return (
    <label htmlFor={checkboxId} className={cn("hf-check", className)}>
      <Checkbox id={checkboxId} {...props} />
      {(label || hint) && (
        <span className="flex flex-col gap-[1px]">
          {label && <span>{label}</span>}
          {hint && (
            <span className="text-[11px] text-[var(--text-tertiary)]">{hint}</span>
          )}
        </span>
      )}
    </label>
  );
}

export { Checkbox, CheckboxField };
