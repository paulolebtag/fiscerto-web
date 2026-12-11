import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

/**
 * Badge do Hubfiscal DS.
 *
 * Variants:
 * - default (primary), secondary (muted), destructive, outline, ghost, link
 * - neutral, success, warning, info, danger    → soft fills (background com tinta da semântica)
 * - solid-success, solid-warning, solid-danger → background sólido (use com parcimônia)
 *
 * Para chips removíveis ou interativos use {@link Chip}.
 */
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-[var(--radius-xs)] border border-transparent px-1.5 py-px text-[11px] font-medium leading-[1.5] whitespace-nowrap transition-[color,box-shadow] focus-visible:border-ring focus-visible:shadow-[var(--shadow-focus)] [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--primary-600)] text-white border-[var(--primary-700)] [a&]:hover:bg-[var(--primary-700)]",
        secondary:
          "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-default)]",
        destructive:
          "bg-[var(--danger-600)] text-white [a&]:hover:bg-[var(--danger-700)]",
        outline:
          "border-[var(--border-default)] text-foreground [a&]:hover:bg-[var(--bg-subtle)]",
        ghost:
          "text-[var(--text-secondary)] [a&]:hover:bg-[var(--bg-subtle)] [a&]:hover:text-foreground",
        link: "text-[var(--text-link)] underline-offset-[3px] [a&]:hover:underline",
        neutral:
          "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-default)]",
        primary:
          "bg-[var(--surface-primary)] text-[var(--on-primary)] border-[color-mix(in_oklab,var(--primary-600)_20%,transparent)]",
        success:
          "bg-[var(--surface-success)] text-[var(--on-success)] border-[color-mix(in_oklab,var(--success-600)_25%,transparent)]",
        warning:
          "bg-[var(--surface-warning)] text-[var(--on-warning)] border-[color-mix(in_oklab,var(--warning-600)_25%,transparent)]",
        info: "bg-[var(--surface-info)] text-[var(--on-info)] border-[color-mix(in_oklab,var(--info-600)_25%,transparent)]",
        danger:
          "bg-[var(--surface-danger)] text-[var(--on-danger)] border-[color-mix(in_oklab,var(--danger-600)_25%,transparent)]",
        "solid-success": "bg-[var(--success-600)] text-white",
        "solid-warning": "bg-[var(--warning-600)] text-white",
        "solid-danger": "bg-[var(--danger-600)] text-white",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
