"use client";

import * as React from "react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

const RadioGroup = React.forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Root>,
  React.ComponentProps<typeof RadioGroupPrimitive.Root>
>(function RadioGroup({ className, ...props }, ref) {
  return (
    <RadioGroupPrimitive.Root
      ref={ref}
      className={cn("grid gap-2", className)}
      {...props}
    />
  );
});

const RadioGroupItem = React.forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Item>,
  React.ComponentProps<typeof RadioGroupPrimitive.Item>
>(function RadioGroupItem({ className, ...props }, ref) {
  return (
    <RadioGroupPrimitive.Item
      ref={ref}
      className={cn(
        "size-4 rounded-full border-[1.5px] border-[var(--border-strong)] bg-[var(--bg-surface)] outline-none transition-colors",
        "hover:border-[var(--primary-500)]",
        "focus-visible:shadow-[var(--shadow-focus)]",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "data-[state=checked]:bg-[var(--primary-600)] data-[state=checked]:border-[var(--primary-600)]",
        className
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator className="flex items-center justify-center">
        <span className="size-1.5 rounded-full bg-white" />
      </RadioGroupPrimitive.Indicator>
    </RadioGroupPrimitive.Item>
  );
});

/** Field wrapper opção radio com label+hint. */
export interface RadioOption {
  value: string;
  label: React.ReactNode;
  hint?: React.ReactNode;
  disabled?: boolean;
}

export interface RadioFieldGroupProps
  extends Omit<React.ComponentProps<typeof RadioGroupPrimitive.Root>, "value" | "onValueChange"> {
  value?: string;
  onValueChange?: (value: string) => void;
  options: RadioOption[];
  direction?: "vertical" | "horizontal";
}

function RadioFieldGroup({
  options,
  direction = "vertical",
  className,
  ...props
}: RadioFieldGroupProps) {
  return (
    <RadioGroup
      className={cn(
        direction === "horizontal" ? "flex flex-wrap gap-4" : "gap-2",
        className
      )}
      {...props}
    >
      {options.map((opt) => {
        const id = `radio-${opt.value}`;
        return (
          <label key={opt.value} htmlFor={id} className="hf-check">
            <RadioGroupItem id={id} value={opt.value} disabled={opt.disabled} />
            <span className="flex flex-col gap-[1px]">
              <span>{opt.label}</span>
              {opt.hint && (
                <span className="text-[11px] text-[var(--text-tertiary)]">{opt.hint}</span>
              )}
            </span>
          </label>
        );
      })}
    </RadioGroup>
  );
}

export { RadioGroup, RadioGroupItem, RadioFieldGroup };
