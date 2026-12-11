"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface SliderProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "type"> {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  formatValue?: (value: number) => string;
  showValue?: boolean;
}

/** Slider linear simples — para casos complexos use Radix Slider. */
export function Slider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  formatValue,
  showValue,
  className,
  ...props
}: SliderProps) {
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        className={cn("hf-slider", className)}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        {...props}
      />
      {showValue && (
        <span className="hf-tabular min-w-[40px] text-right text-[12px] text-[var(--text-secondary)]">
          {formatValue ? formatValue(value) : value}
        </span>
      )}
    </div>
  );
}
