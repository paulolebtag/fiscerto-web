"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";
import { UserMenu } from "@/components/layout/UserMenu";
import { CreditsBadge } from "@/components/layout/CreditsBadge";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { PlanMenu } from "@/components/layout/PlanMenu";
import { Sidebar } from "@/components/layout/Sidebar";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { useTenant } from "@/contexts/TenantContext";
import { breadcrumbStore } from "@/lib/breadcrumb-store";
import { commandPaletteBus } from "@/lib/command-palette-bus";

/* Labels para breadcrumbs */
const LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  noticias: "Avisos",
  suporte: "Suporte",
  academia: "Academia",   // a rota e /noticias, mas o modulo se chama Avisos na UI
  audits: "Auditorias",
  companies: "Empresas",
  conversations: "Conversas",
  contacts: "Contatos",
  clients: "Clientes",
  agents: "Agentes",
  instances: "Instâncias",
  users: "Usuários",
  tenants: "Tenants",
  "master-settings": "Configurações globais",
  "master-users": "Usuários master",
  payments: "Pagamentos",
  credits: "Créditos",
  settings: "Configurações",
  "change-password": "Trocar senha",
  setup: "Setup",
  "setup-workspace": "Setup do workspace",
  onboarding: "Onboarding",
  "select-tenant": "Selecionar tenant",
  "select-parent": "Selecionar contexto",
};

function labelFor(segment: string): string {
  if (LABELS[segment]) return LABELS[segment];
  // IDs numéricos ou tokens dinâmicos
  if (/^\d+$/.test(segment)) return `#${segment}`;
  if (segment.length > 16) return segment.slice(0, 8) + "…";
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

export function AppTopbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const { user } = useAuth();
  const { selectedTenant } = useTenant();

  // Re-renderiza quando uma página registra um rótulo (ex.: UUID → nome). U7.6.
  React.useSyncExternalStore(
    breadcrumbStore.subscribe,
    breadcrumbStore.getVersion,
    () => 0
  );

  const segments = pathname.split("/").filter(Boolean);
  const crumbs = segments.map((seg, i) => ({
    label: breadcrumbStore.get(seg) ?? labelFor(seg),
    href: "/" + segments.slice(0, i + 1).join("/"),
    isLast: i === segments.length - 1,
  }));

  const showCredits =
    !!selectedTenant &&
    !!user &&
    (selectedTenant.tenant_user_role === "admin" ||
      selectedTenant.tenant_user_role === "agents_admin" ||
      user.user_is_master_admin);

  return (
    <div
      className={cn(
        "sticky top-0 z-[var(--z-sticky)] flex h-12 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 backdrop-blur-[12px] md:px-6",
        "bg-[color-mix(in_oklab,var(--bg-canvas)_92%,transparent)]"
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {/* Hamburger — só mobile */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-label="Abrir menu"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-foreground md:hidden"
            >
              <Icon name="menu" size={16} />
            </button>
          </SheetTrigger>
          <SheetContent
            side="left"
            showClose={false}
            className="w-[280px] p-0 [&_aside]:h-full [&_aside]:border-r-0"
          >
            <Sidebar onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>

        {/* Breadcrumbs */}
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1 text-[12px] text-[var(--text-tertiary)]"
        >
          <Link
            href="/dashboard"
            className="hidden rounded-[3px] px-1 py-0.5 hover:bg-[var(--bg-subtle)] hover:text-foreground md:inline"
          >
            Início
          </Link>
          {crumbs.map((c, i) => (
            <React.Fragment key={i}>
              {(i > 0 || (i === 0 && true)) && (
                <Icon
                  name="chevronRight"
                  size={11}
                  className={cn(
                    "shrink-0 text-[var(--text-disabled)]",
                    i === 0 && "hidden md:inline"
                  )}
                />
              )}
              {c.isLast ? (
                <span className="truncate font-medium text-foreground">{c.label}</span>
              ) : (
                <Link
                  href={c.href}
                  className="truncate rounded-[3px] px-1 py-0.5 hover:bg-[var(--bg-subtle)] hover:text-foreground"
                >
                  {c.label}
                </Link>
              )}
            </React.Fragment>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-2">
        {/* Botão visível que abre a busca global (Ctrl/⌘+K) — descoberta sem depender do atalho. */}
        <button
          type="button"
          onClick={() => commandPaletteBus.open()}
          aria-label="Buscar página"
          title="Buscar página (Ctrl+K)"
          className="inline-flex h-8 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[12px] text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-foreground"
        >
          <Icon name="search" size={14} />
          <span className="hidden lg:inline">Buscar…</span>
          <kbd className="hidden rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1 py-px font-mono text-[10px] font-medium leading-none text-[var(--text-tertiary)] lg:inline">
            Ctrl K
          </kbd>
        </button>
        {showCredits && <PlanMenu />}
        {showCredits && <CreditsBadge />}
        <UserMenu />
      </div>
      <CommandPalette />
    </div>
  );
}
