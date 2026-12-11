"use client";

import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";

export interface ComboboxOption<T extends string | number = string> {
  value: T;
  label: React.ReactNode;
  searchText?: string;
  hint?: React.ReactNode;
  disabled?: boolean;
}

export interface ComboboxProps<T extends string | number = string> {
  value: T | null;
  onValueChange: (value: T | null) => void;
  options: ComboboxOption<T>[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
  /** Largura do popup (px). Default: largura do trigger. */
  popoverWidth?: number;
  /** Renderiza ícone à esquerda do valor. */
  iconLeft?: React.ReactNode;
}

/**
 * Combobox = Select com busca interna. Use para listas longas (>10 itens) ou
 * quando o usuário precisar tipar para encontrar.
 */
export function Combobox<T extends string | number = string>({
  value,
  onValueChange,
  options,
  placeholder = "Selecionar…",
  searchPlaceholder = "Buscar…",
  emptyText = "Nenhum resultado",
  disabled,
  size = "md",
  className,
  popoverWidth,
  iconLeft,
}: ComboboxProps<T>) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");

  const filtered = React.useMemo(() => {
    if (!query) return options;
    const q = query.toLowerCase();
    return options.filter((o) => {
      const text = (o.searchText ?? String(o.label)).toLowerCase();
      return text.includes(q);
    });
  }, [options, query]);

  const selected = options.find((o) => o.value === value);

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild disabled={disabled}>
        <button
          type="button"
          className={cn(
            "hf-input-wrap w-full text-left",
            `size-${size}`,
            disabled && "disabled",
            className
          )}
          disabled={disabled}
        >
          {iconLeft && <div className="hf-input-icon">{iconLeft}</div>}
          <span
            className={cn(
              "hf-input flex items-center",
              !selected && "text-[var(--text-tertiary)]"
            )}
          >
            {selected ? selected.label : placeholder}
          </span>
          <div className="hf-input-icon">
            <Icon name="chevronDown" size={12} />
          </div>
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={4}
          style={popoverWidth ? { width: popoverWidth } : undefined}
          className={cn(
            "z-[var(--z-popover)] min-w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] outline-none"
          )}
        >
          <div className="border-b border-[var(--border-subtle)] p-2">
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-7 text-[12px]"
            />
          </div>
          <div className="max-h-60 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-[12px] text-[var(--text-tertiary)]">
                {emptyText}
              </div>
            ) : (
              filtered.map((opt) => (
                <button
                  key={String(opt.value)}
                  type="button"
                  disabled={opt.disabled}
                  onClick={() => {
                    onValueChange(opt.value);
                    setOpen(false);
                    setQuery("");
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-[var(--radius-xs)] px-2 py-1.5 text-left text-[12.5px] outline-none transition-colors",
                    "hover:bg-[var(--bg-subtle)]",
                    opt.disabled && "opacity-50 cursor-not-allowed",
                    value === opt.value && "bg-[var(--bg-subtle)] font-medium"
                  )}
                >
                  <span className="flex-1 truncate">{opt.label}</span>
                  {value === opt.value && (
                    <Icon name="check" size={12} strokeWidth={2.5} />
                  )}
                </button>
              ))
            )}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
