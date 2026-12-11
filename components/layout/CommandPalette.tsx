"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Icon, type IconName } from "@/components/ui/icon";
import { useAuth } from "@/contexts/AuthContext";
import { useTenant } from "@/contexts/TenantContext";
import { buildNavCtx, flattenVisibleNav } from "./nav";
import { commandPaletteBus } from "@/lib/command-palette-bus";
import { api } from "@/lib/api";

interface ResultadoConteudo {
  tipo: string;
  id: string;
  titulo: string;
  detalhe: string;
  href: string;
}

/** Ícone e rótulo por tipo. Sem isto o usuário não sabe se clicou numa empresa ou numa nota. */
const TIPO: Record<string, { icone: IconName; rotulo: string }> = {
  empresa: { icone: "building", rotulo: "Empresa" },
  auditoria: { icone: "fileText", rotulo: "Auditoria" },
  cliente: { icone: "users", rotulo: "Cliente" },
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, ""); // remove acentos (sem range literal)

/**
 * Busca global (Ctrl/⌘+K) — U7.2 + U7.2b.
 *
 * Duas fontes na mesma lista: as PÁGINAS (filtradas aqui, porque o menu já está em memória) e o
 * CONTEÚDO — empresas, auditorias, clientes — que vem do backend.
 *
 * ⚠️ O conteúdo NÃO é filtrado aqui. Quem decide o que este usuário pode ver é o
 * `search/content`, onde cada ramo da query filtra por tenant. Se a tela filtrasse, o servidor
 * já teria mandado o dado alheio — e "não mostrei" não é o mesmo que "não entreguei".
 */
export function CommandPalette() {
  const router = useRouter();
  const { user } = useAuth();
  const { selectedTenant, isSubTenant } = useTenant();
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Abre também via botão visível na topbar (bus) — descoberta sem depender do atalho.
  React.useEffect(() => commandPaletteBus.subscribe(() => setOpen(true)), []);

  // ---- U7.2b: conteúdo vindo do backend --------------------------------------------------
  const [conteudo, setConteudo] = React.useState<ResultadoConteudo[]>([]);
  const [buscando, setBuscando] = React.useState(false);

  React.useEffect(() => {
    const termo = q.trim();
    // Menos de 2 caracteres não vale uma ida ao servidor — e o backend recusaria de qualquer
    // jeito. Limpar aqui evita mostrar o resultado da busca ANTERIOR enquanto o usuário apaga.
    if (!open || !selectedTenant || termo.length < 2) {
      setConteudo([]);
      return;
    }
    // Debounce: sem ele, "empresa" dispara 7 buscas e a última a chegar (não a última a sair)
    // seria a que fica na tela.
    let vivo = true;
    const t = setTimeout(() => {
      setBuscando(true);
      api
        .post<{ resultados: ResultadoConteudo[] }>("/search/content", {
          tenant_id: selectedTenant.tenant_id,
          q: termo,
        })
        .then((r) => { if (vivo) setConteudo(r.resultados ?? []); })
        // Falha aqui não pode apagar a busca de páginas, que funciona offline do backend.
        .catch(() => { if (vivo) setConteudo([]); })
        .finally(() => { if (vivo) setBuscando(false); });
    }, 250);
    return () => { vivo = false; clearTimeout(t); };
  }, [q, open, selectedTenant]);

  const ctx = buildNavCtx(user, selectedTenant, isSubTenant);
  const items = flattenVisibleNav(ctx);
  const query = q.trim();
  const filtered = query
    ? items.filter((it) => norm(it.label + " " + it.section).includes(norm(query)))
    : items;

  const go = (href: string) => {
    setOpen(false);
    setQ("");
    router.push(href);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQ("");
      }}
    >
      <DialogContent className="max-w-lg gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Buscar página</DialogTitle>
        <div className="border-b border-[var(--border-subtle)] p-2">
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar página, empresa, nota… (Ctrl+K)"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                // Conteúdo vem primeiro: quem digitou "IVAIR" quer a empresa, não a página que
                // por acaso tem essas letras no nome.
                const alvo = conteudo[0]?.href ?? filtered[0]?.href;
                if (alvo) {
                  e.preventDefault();
                  go(alvo);
                }
              }
            }}
          />
        </div>
        <div className="max-h-80 overflow-y-auto p-1">
          {/* Conteúdo primeiro: é o que a pessoa foi buscar quando digitou um nome próprio. */}
          {conteudo.length > 0 && (
            <>
              <div className="px-2.5 pb-1 pt-2 text-[10.5px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
                Resultados
              </div>
              {conteudo.map((r) => {
                const t = TIPO[r.tipo] ?? { icone: "search" as IconName, rotulo: r.tipo };
                return (
                  <button
                    key={r.tipo + r.id}
                    type="button"
                    onClick={() => go(r.href)}
                    className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-foreground"
                  >
                    <Icon name={t.icone} size={14} />
                    <span className="truncate">{r.titulo}</span>
                    {r.detalhe ? (
                      <span className="truncate text-[11px] text-[var(--text-tertiary)]">
                        {r.detalhe}
                      </span>
                    ) : null}
                    <span className="ml-auto shrink-0 text-[11px] text-[var(--text-tertiary)]">
                      {t.rotulo}
                    </span>
                  </button>
                );
              })}
            </>
          )}

          {filtered.length > 0 && (
            <>
              {conteudo.length > 0 && (
                <div className="px-2.5 pb-1 pt-2 text-[10.5px] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">
                  Páginas
                </div>
              )}
              {filtered.map((it) => (
                <button
                  key={it.href}
                  type="button"
                  onClick={() => go(it.href)}
                  className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-foreground"
                >
                  <Icon name={it.icon as IconName} size={14} />
                  <span className="truncate">{it.label}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-[var(--text-tertiary)]">
                    {it.section}
                  </span>
                </button>
              ))}
            </>
          )}

          {/* "Nada encontrado" só depois que a busca terminou: dizer isso enquanto o servidor
              ainda responde faz o usuário desistir de algo que existe. */}
          {filtered.length === 0 && conteudo.length === 0 && (
            <div className="px-3 py-6 text-center text-sm text-[var(--text-tertiary)]">
              {buscando ? "Buscando…" : "Nada encontrado"}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
