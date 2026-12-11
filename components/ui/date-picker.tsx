"use client";

import * as React from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";
import { MaskedInput } from "@/components/ui/masked-input";

/**
 * DatePicker simples — input com máscara DD/MM/AAAA + calendar mini popover.
 * Para casos avançados (range, presets), monte sobre Popover+CalendarMini.
 */

export interface DatePickerProps {
  value?: Date | null;
  onChange: (date: Date | null) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Texto de erro do field — passa por aria-invalid */
  error?: boolean;
  className?: string;
}

function formatDate(d?: Date | null): string {
  if (!d) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = d.getFullYear();
  return `${dd}/${mm}/${yy}`;
}

function parseDate(s: string): Date | null {
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (
    d.getFullYear() !== Number(yyyy) ||
    d.getMonth() !== Number(mm) - 1 ||
    d.getDate() !== Number(dd)
  )
    return null;
  return d;
}

export function DatePicker({
  value,
  onChange,
  placeholder = "DD/MM/AAAA",
  disabled,
  className,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState(formatDate(value));

  React.useEffect(() => {
    setText(formatDate(value));
  }, [value]);

  const commit = (s: string) => {
    setText(s);
    const d = parseDate(s);
    if (d) onChange(d);
    else if (s === "") onChange(null);
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Anchor asChild>
        <div className={cn("relative", className)}>
          <MaskedInput
            mask="date"
            value={text}
            onValueChange={({ formatted }) => commit(formatted)}
            placeholder={placeholder}
            disabled={disabled}
          />
          <PopoverPrimitive.Trigger asChild>
            <button
              type="button"
              disabled={disabled}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-subtle)] hover:text-foreground"
              aria-label="Abrir calendário"
            >
              <Icon name="calendar" size={13} />
            </button>
          </PopoverPrimitive.Trigger>
        </div>
      </PopoverPrimitive.Anchor>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={4}
          className="z-[var(--z-dropdown)] outline-none"
        >
          <CalendarGrid
            value={value ?? null}
            onSelect={(d) => {
              onChange(d);
              setOpen(false);
            }}
          />
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

/** Calendário mini standalone. Use também separadamente em popovers customizados. */
export interface CalendarGridProps {
  value?: Date | null;
  onSelect: (date: Date) => void;
  /** Mês a exibir; default = mês de `value` ou hoje */
  month?: Date;
  onMonthChange?: (month: Date) => void;
}

const DOW = ["D", "S", "T", "Q", "Q", "S", "S"];
const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export function CalendarGrid({ value, onSelect, month, onMonthChange }: CalendarGridProps) {
  const initial = month ?? value ?? new Date();
  const [m, setM] = React.useState<Date>(new Date(initial.getFullYear(), initial.getMonth(), 1));

  React.useEffect(() => {
    if (month) setM(new Date(month.getFullYear(), month.getMonth(), 1));
  }, [month]);

  const goto = (delta: number) => {
    const next = new Date(m.getFullYear(), m.getMonth() + delta, 1);
    setM(next);
    onMonthChange?.(next);
  };

  const firstDow = m.getDay();
  const daysInMonth = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const daysPrev = new Date(m.getFullYear(), m.getMonth(), 0).getDate();
  const today = new Date();

  const cells: { day: number; muted: boolean; date: Date }[] = [];
  for (let i = 0; i < firstDow; i++) {
    const day = daysPrev - firstDow + 1 + i;
    cells.push({
      day,
      muted: true,
      date: new Date(m.getFullYear(), m.getMonth() - 1, day),
    });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, muted: false, date: new Date(m.getFullYear(), m.getMonth(), d) });
  }
  let extra = 1;
  while (cells.length < 42) {
    cells.push({
      day: extra,
      muted: true,
      date: new Date(m.getFullYear(), m.getMonth() + 1, extra),
    });
    extra++;
  }

  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  return (
    <div className="hf-cal">
      <div className="hf-cal-header">
        <button type="button" className="hf-cal-nav" onClick={() => goto(-1)} aria-label="Mês anterior">
          <Icon name="chevronLeft" size={11} />
        </button>
        <span className="hf-cal-title">
          {MONTHS[m.getMonth()]} {m.getFullYear()}
        </span>
        <button type="button" className="hf-cal-nav" onClick={() => goto(1)} aria-label="Próximo mês">
          <Icon name="chevronRight" size={11} />
        </button>
      </div>
      <div className="hf-cal-grid">
        {DOW.map((d, i) => (
          <div key={i} className="hf-cal-dow">
            {d}
          </div>
        ))}
        {cells.map((c, i) => {
          const isToday = sameDay(c.date, today);
          const isSelected = value && sameDay(c.date, value);
          return (
            <button
              key={i}
              type="button"
              className={cn(
                "hf-cal-day",
                c.muted && "muted",
                isToday && !isSelected && "today",
                isSelected && "selected"
              )}
              onClick={() => onSelect(c.date)}
            >
              {c.day}
            </button>
          );
        })}
      </div>
    </div>
  );
}
