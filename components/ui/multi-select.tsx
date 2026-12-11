"use client";

import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";

export interface MultiSelectOption<T extends string | number = string> {
  value: T;
  label: React.ReactNode;
  searchText?: string;
  disabled?: boolean;
}

export interface MultiSelectProps<T extends string | number = string> {
  values: T[];
  onValuesChange: (values: T[]) => void;
  options: MultiSelectOption<T>[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * MultiSelect com chips removíveis e busca.
 */
export function MultiSelect<T extends string | number = string>({
  values,
  onValuesChange,
  options,
  placeholder = "Selecionar…",
  searchPlaceholder = "Buscar…",
  emptyText = "Nenhum resultado",
  disabled,
  className,
}: MultiSelectProps<T>) {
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

  const toggle = (v: T) => {
    onValuesChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  };
  const remove = (v: T) => {
    onValuesChange(values.filter((x) => x !== v));
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild disabled={disabled}>
        <button
          type="button"
          className={cn(
            "hf-input-wrap min-h-8 h-auto flex-wrap gap-1 p-1 text-left",
            disabled && "disabled",
            className
          )}
          disabled={disabled}
        >
          <div className="flex flex-1 flex-wrap items-center gap-1">
            {values.length === 0 ? (
              <span className="px-2 text-[12px] text-[var(--text-tertiary)]">
                {placeholder}
              </span>
            ) : (
              values.map((v) => {
                const opt = options.find((o) => o.value === v);
                return (
                  <span
                    key={String(v)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Chip variant="filter" onRemove={() => remove(v)}>
                      {opt?.label ?? v}
                    </Chip>
                  </span>
                );
              })
            )}
          </div>
          <div className="hf-input-icon">
            <Icon name="chevronDown" size={12} />
          </div>
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={4}
          className="z-[var(--z-popover)] min-w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] outline-none"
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
              filtered.map((opt) => {
                const checked = values.includes(opt.value);
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => toggle(opt.value)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-[var(--radius-xs)] px-2 py-1.5 text-left text-[12.5px] outline-none transition-colors",
                      "hover:bg-[var(--bg-subtle)]",
                      opt.disabled && "opacity-50 cursor-not-allowed"
                    )}
                  >
                    <span className="flex-1 truncate">{opt.label}</span>
                    {checked && (
                      <Icon
                        name="check"
                        size={12}
                        strokeWidth={2.5}
                        className="text-[var(--primary-600)]"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
