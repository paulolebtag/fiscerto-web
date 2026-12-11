import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Input text — densidade compacta do Hubfiscal DS (32px).
 * Para máscaras BR (cnpj/cpf/currency/date/phone) use {@link MaskedInput}.
 * Para wrap com label/hint/error use {@link Field}.
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-8 w-full min-w-0 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-[13px] transition-[color,box-shadow,border-color] outline-none",
        "selection:bg-primary selection:text-primary-foreground",
        "file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-[12px] file:font-medium file:text-foreground",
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

export { Input }
