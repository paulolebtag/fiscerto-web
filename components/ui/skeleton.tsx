import * as React from "react";
import { cn } from "@/lib/utils";

export interface SkeletonProps extends React.HTMLAttributes<HTMLSpanElement> {
  width?: number | string;
  height?: number | string;
  radius?: number;
}

/** Skeleton loader com shimmer. Use enquanto dados carregam. */
export function Skeleton({
  width = "100%",
  height = 12,
  radius = 4,
  style,
  className,
  ...props
}: SkeletonProps) {
  return (
    <span
      className={cn("hf-skel", className)}
      style={{
        display: "block",
        width,
        height,
        borderRadius: radius,
        ...style,
      }}
      {...props}
    />
  );
}
