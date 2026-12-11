import * as React from "react"

import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "w-full min-h-[72px] rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-2 text-[13px] leading-[1.5] transition-[color,box-shadow,border-color] outline-none",
        "placeholder:text-[var(--text-tertiary)]",
        "hover:border-[var(--border-strong)]",
        "focus-visible:border-ring focus-visible:shadow-[var(--shadow-focus)]",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-[var(--bg-muted)] disabled:text-[var(--text-disabled)]",
        "aria-invalid:border-[var(--danger-500)] aria-invalid:focus-visible:shadow-[var(--shadow-focus-danger)]",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
