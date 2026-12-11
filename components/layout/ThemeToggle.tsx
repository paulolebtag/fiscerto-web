"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";

export interface ThemeToggleProps {
  className?: string;
  /** "switch" mostra ícone+texto (footer da sidebar). "icon" mostra só o ícone. */
  variant?: "switch" | "icon";
}

/**
 * Toggle light/dark mode usando next-themes.
 * Evita flash durante hydration com placeholder até `mounted=true`.
 */
export function ThemeToggle({ className, variant = "switch" }: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const current = mounted ? (theme === "system" ? resolvedTheme : theme) : "light";
  const next = current === "dark" ? "light" : "dark";

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={() => setTheme(next)}
        aria-label={`Mudar para ${next === "dark" ? "modo escuro" : "modo claro"}`}
        className={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-foreground",
          className
        )}
      >
        <Icon name={current === "dark" ? "sun" : "moon"} size={14} />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={`Mudar para ${next === "dark" ? "modo escuro" : "modo claro"}`}
      className={cn(
        "inline-flex h-7 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-foreground",
        className
      )}
    >
      <Icon name={current === "dark" ? "sun" : "moon"} size={12} />
      <span suppressHydrationWarning>{current === "dark" ? "Light" : "Dark"}</span>
    </button>
  );
}
