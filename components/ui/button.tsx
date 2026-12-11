import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

/**
 * Botão do Hubfiscal Design System.
 *
 * Densidade compacta:  default = 32px (h-8) | xs = 22px | sm = 28px | lg = 40px.
 * Variants (default/destructive/outline/secondary/ghost/link) consomem
 * tokens shadcn remapeados em globals.css para o DS hubfiscal.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] text-[13px] font-medium whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:shadow-[var(--shadow-focus)] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--action-primary-bg)] text-[var(--action-primary-fg)] hover:bg-[var(--action-primary-bg-hover)] active:bg-[var(--action-primary-bg-active)] shadow-[var(--shadow-xs),inset_0_1px_0_0_oklch(1_0_0_/_0.10)]",
        destructive:
          "bg-[var(--action-danger-bg)] text-[var(--action-danger-fg)] hover:bg-[var(--action-danger-bg-hover)] active:bg-[var(--action-danger-bg-active)] focus-visible:shadow-[var(--shadow-focus-danger)] shadow-[var(--shadow-xs),inset_0_1px_0_0_oklch(1_0_0_/_0.10)]",
        outline:
          "border border-[var(--action-secondary-border)] bg-transparent text-[var(--action-secondary-fg)] hover:bg-[var(--action-secondary-bg-hover)] hover:border-[var(--border-strong)] active:bg-[var(--action-secondary-bg-active)]",
        secondary:
          "border border-[var(--action-secondary-border)] bg-[var(--action-secondary-bg)] text-[var(--action-secondary-fg)] hover:bg-[var(--action-secondary-bg-hover)] hover:border-[var(--border-strong)] active:bg-[var(--action-secondary-bg-active)] shadow-[var(--shadow-xs)]",
        ghost:
          "bg-transparent text-[var(--action-ghost-fg)] hover:bg-[var(--action-ghost-bg-hover)] active:bg-[var(--action-ghost-bg-active)]",
        link: "text-[var(--text-link)] underline-offset-[3px] hover:underline hover:text-[var(--text-link-hover)] p-0 h-auto",
      },
      size: {
        default: "h-8 px-3 has-[>svg]:px-2.5",
        xs: "h-[22px] gap-1 px-2 text-[11px] [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 px-2.5 text-[12px]",
        lg: "h-10 px-4 text-[14px]",
        icon: "size-8",
        "icon-xs": "size-[22px] [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
