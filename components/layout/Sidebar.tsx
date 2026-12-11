"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { usePendencias } from "@/contexts/PendenciasContext";
import { Icon } from "@/components/ui/icon";
import { useAuth } from "@/contexts/AuthContext";
import { useTenant } from "@/contexts/TenantContext";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { TenantSwitcher } from "@/components/layout/TenantSwitcher";
import { effectiveBranding } from "@/components/providers/BrandingProvider";
import { resolveBrandDisplay } from "@/lib/branding";
import { NAV, buildNavCtx, isItemActive, type NavCtx, type NavItem } from "./nav";


export interface SidebarProps {
  /** Disparado quando o usuário clica em um link — útil pra fechar drawer mobile. */
  onNavigate?: () => void;
  className?: string;
}


function NavLink({
  item,
  ctx,
  pathname,
  onNavigate,
  depth = 0,
}: {
  item: NavItem;
  ctx: NavCtx;
  pathname: string;
  onNavigate?: () => void;
  depth?: number;
}) {
  const active = item.match ? item.match(pathname) : isItemActive(item.href, pathname, item.exact);
  const pendencias = usePendencias();
  // U7.6b — só entra badge o que espera uma ação SUA. Número que apenas informa vira
  // enfeite, e enfeite piscando na navegação ensina a ignorar o badge que importa.
  const pendentes =
    item.href === "/suporte" ? pendencias.suporte
    : item.href === "/payments/estornos" ? pendencias.estornos
    : item.href === "/noticias" ? pendencias.avisos
    : 0;
  const visibleChildren = item.children?.filter((c) => c.show(ctx)) ?? [];
  const hasChildren = visibleChildren.length > 0;
  const childActive = visibleChildren.some((c) =>
    c.match ? c.match(pathname) : isItemActive(c.href, pathname, c.exact),
  );

  return (
    <>
      <Link
        href={item.href}
        onClick={onNavigate}
        className={cn(
          "flex items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-[12.5px] font-medium leading-tight transition-colors",
          depth > 0 && "pl-7",
          active || (hasChildren && childActive && pathname === item.href)
            ? "bg-[var(--surface-primary)] text-[var(--on-primary)]"
            : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-foreground"
        )}
      >
        {depth === 0 && <Icon name={item.icon} size={13} />}
        <span className="truncate">{item.label}</span>
        {/* P6.1f — só aparece quando há algo esperando por você; zero não vira "0" na tela */}
        {pendentes > 0 && (
          <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--danger-600)] px-1 text-[10px] font-semibold leading-none text-white">
            {pendentes > 9 ? '9+' : pendentes}
          </span>
        )}
      </Link>
      {hasChildren &&
        visibleChildren.map((child) => (
          <NavLink
            key={child.href}
            item={child}
            ctx={ctx}
            pathname={pathname}
            onNavigate={onNavigate}
            depth={depth + 1}
          />
        ))}
    </>
  );
}

export function Sidebar({ onNavigate, className }: SidebarProps) {
  const pathname = usePathname();
  const { user, tenants } = useAuth();
  const { selectedTenant, selectedParent, isSubTenant } = useTenant();
  const branding = effectiveBranding(selectedTenant, selectedParent);
  const router = useRouter();

  const ctx: NavCtx = buildNavCtx(user, selectedTenant, isSubTenant);

  return (
    <aside
      className={cn(
        "flex h-dvh flex-col overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]",
        className
      )}
    >
      {/* Header — logo fixa Hubfiscal */}
      <Link
        href="/dashboard"
        onClick={onNavigate}
        className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-4 outline-none transition-colors hover:bg-[var(--bg-subtle)]"
      >
        {(() => {
          const display = resolveBrandDisplay({
            brandMode: branding.brandMode,
            brandTitle: branding.brandTitle,
            wordmarkUrl: branding.wordmarkUrl,
            logoUrl: branding.logoUrl,
          });
          if (display.kind === "wordmark") {
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={display.src}
                alt=""
                className="h-9 w-full min-w-0 object-contain object-left"
              />
            );
          }
          return (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={display.symbolSrc} alt="" className="h-7 w-7 shrink-0 object-contain" />
              <div className="truncate text-[13px] font-semibold leading-tight tracking-[-0.01em] text-foreground">
                {display.title === "fiscerto.com" ? (
                  <>
                    fiscerto<span className="text-[var(--text-tertiary)]">.com</span>
                  </>
                ) : (
                  display.title
                )}
              </div>
            </>
          );
        })()}
      </Link>

      {/* Nav (scrollable) */}
      <nav className="flex-1 overflow-y-auto p-2">
        {NAV.map((group) => {
          const items = group.items.filter((item) => item.show(ctx));
          if (items.length === 0) return null;
          return (
            <div key={group.section}>
              <div className="px-2.5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                {group.section}
              </div>
              {items.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  ctx={ctx}
                  pathname={pathname}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] px-3 py-3">
        {tenants.length > 1 && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
              Tenant
            </span>
            <TenantSwitcher />
          </div>
        )}
        {isSubTenant && (selectedTenant?.tenant_parents?.length ?? 0) > 1 && (
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem("trm_parent_rel_id");
              router.push("/select-parent");
              onNavigate?.();
            }}
            className="inline-flex h-7 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-foreground"
          >
            <Icon name="refresh" size={12} />
            Trocar de contexto
          </button>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
            Tema
          </span>
          <ThemeToggle />
        </div>
      </div>
    </aside>
  );
}
