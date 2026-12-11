import * as React from "react";
import { cn } from "@/lib/utils";

export interface SpinnerProps extends React.HTMLAttributes<HTMLSpanElement> {
  size?: number;
}

/** Spinner. Use em botões `loading` ou em estados de carregamento inline. */
export function Spinner({ size = 14, className, style, ...props }: SpinnerProps) {
  return (
    <span
      className={cn("hf-spinner", className)}
      style={{ width: size, height: size, ...style }}
      {...props}
    />
  );
}
