import * as React from "react";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";

export interface BreadcrumbItem {
  label: React.ReactNode;
  href?: string;
  onClick?: () => void;
}

export interface BreadcrumbsProps extends React.HTMLAttributes<HTMLElement> {
  items: BreadcrumbItem[];
}

/** Breadcrumbs — último item destacado como current. */
export function Breadcrumbs({ items, className, ...props }: BreadcrumbsProps) {
  return (
    <nav className={cn("hf-breadcrumbs", className)} aria-label="Breadcrumb" {...props}>
      {items.map((item, i) => (
        <React.Fragment key={i}>
          {i > 0 && <Icon name="chevronRight" size={11} className="hf-breadcrumbs-sep" />}
          {i === items.length - 1 ? (
            <span className="current">{item.label}</span>
          ) : item.href ? (
            <a href={item.href}>{item.label}</a>
          ) : (
            <button type="button" onClick={item.onClick}>
              {item.label}
            </button>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}
