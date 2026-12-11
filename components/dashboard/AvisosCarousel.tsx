"use client";

/**
 * Carrossel de avisos na tela inicial. Mostra os 5 comunicados mais recentes que ESTE usuário deve
 * ver (quem vê o quê é decidido no backend `news/list`, nunca aqui) como um banner estilizado, com
 * cor personalizada por aviso. Se não houver nenhum aviso, não renderiza nada (fica invisível).
 *
 * O "Leia mais" abre o artigo completo num modal — o banner mostra só título + um trecho. A aba
 * "Avisos" (/noticias) segue existindo com a lista completa, do jeito que era; isto é um atalho
 * visual, não substitui a tela.
 */

import * as React from "react";
import { api } from "@/lib/api";
import { useTenant } from "@/contexts/TenantContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  normalizarCor,
  corBanner,
  bannerEhEscuro,
  type AvisoCor,
} from "@/lib/aviso-cores";

interface NewsItem {
  news_id: string;
  news_title: string;
  news_body: string;
  news_pinned: boolean;
  news_published_at: string | null;
  news_color?: string | null;
  // E6: o news/list passou a devolver tambem os rascunhos/despublicados DO dono (para ele
  // poder republicar na tela de Avisos). No banner da home eles nao entram.
  news_is_published?: boolean;
  lido?: boolean;
}
interface NewsResponse {
  news: NewsItem[];
}

const MAX_BANNERS = 5;
const AUTO_MS = 7000;

function formatarData(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

export function AvisosCarousel({ previewItems }: { previewItems?: NewsItem[] } = {}) {
  const { selectedTenant } = useTenant();
  const [avisos, setAvisos] = React.useState<NewsItem[] | null>(previewItems ?? null);
  const [idx, setIdx] = React.useState(0);
  const [aberto, setAberto] = React.useState<NewsItem | null>(null);
  const [pausado, setPausado] = React.useState(false);

  React.useEffect(() => {
    if (previewItems) return; // preview: usa os itens passados, não busca no backend
    if (!selectedTenant) return;
    let cancel = false;
    // Falha em silêncio: um aviso é um extra da home, não pode nunca derrubar o dashboard.
    api
      .post<NewsResponse>("/news/list", { tenant_id: selectedTenant.tenant_id })
      .then((d) => {
        if (!cancel)
          setAvisos(
            (d.news ?? []).filter((n) => n.news_is_published !== false).slice(0, MAX_BANNERS),
          );
      })
      .catch(() => {
        if (!cancel) setAvisos([]);
      });
    return () => {
      cancel = true;
    };
  }, [selectedTenant]);

  const total = avisos?.length ?? 0;

  // Mantém o índice válido se a lista encolher.
  React.useEffect(() => {
    if (idx > total - 1) setIdx(0);
  }, [total, idx]);

  // Auto-avanço: só com mais de um, e pausa no hover / com o modal aberto.
  React.useEffect(() => {
    if (total <= 1 || pausado || aberto) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % total), AUTO_MS);
    return () => clearInterval(t);
  }, [total, pausado, aberto]);

  if (avisos === null || total === 0) return null;

  const atual = avisos[Math.min(idx, total - 1)];
  const cor: AvisoCor = normalizarCor(atual.news_color);
  const escuro = bannerEhEscuro(cor);
  const corMutedTexto = escuro ? "rgba(255,255,255,0.85)" : "var(--text-secondary)";
  const ir = (delta: number) => setIdx((i) => (i + delta + total) % total);

  return (
    <div
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
    >
      <div
        className="relative overflow-hidden rounded-[var(--radius-lg)] px-5 py-4"
        style={corBanner(cor)}
        role="region"
        aria-label="Avisos"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center gap-2">
              <Icon name="bell" size={13} />
              {atual.news_pinned && (
                <Badge variant={escuro ? "neutral" : "primary"}>Fixado</Badge>
              )}
              {atual.news_published_at && (
                <span className="hf-tabular text-xs" style={{ color: corMutedTexto }}>
                  {formatarData(atual.news_published_at)}
                </span>
              )}
            </div>
            <h3 className="truncate text-base font-semibold">{atual.news_title}</h3>
            <p
              className="mt-0.5 line-clamp-2 text-sm"
              style={{ color: corMutedTexto }}
            >
              {atual.news_body}
            </p>
            <button
              type="button"
              onClick={() => setAberto(atual)}
              className="mt-2 inline-flex items-center gap-1 text-sm font-medium underline-offset-2 hover:underline"
            >
              Leia mais <Icon name="arrowRight" size={13} />
            </button>
          </div>

          {total > 1 && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="Aviso anterior"
                onClick={() => ir(-1)}
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-black/10"
                style={escuro ? { color: "#fff" } : undefined}
              >
                <Icon name="chevronLeft" size={16} />
              </button>
              <button
                type="button"
                aria-label="Próximo aviso"
                onClick={() => ir(1)}
                className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-black/10"
                style={escuro ? { color: "#fff" } : undefined}
              >
                <Icon name="chevronRight" size={16} />
              </button>
            </div>
          )}
        </div>

        {total > 1 && (
          <div className="mt-3 flex items-center gap-1.5">
            {avisos.map((a, i) => (
              <button
                key={a.news_id}
                type="button"
                aria-label={`Ir para o aviso ${i + 1}`}
                onClick={() => setIdx(i)}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: i === idx ? 18 : 6,
                  background: escuro
                    ? i === idx
                      ? "#fff"
                      : "rgba(255,255,255,0.5)"
                    : i === idx
                      ? "var(--text-primary)"
                      : "var(--border-strong)",
                }}
              />
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!aberto} onOpenChange={(o) => !o && setAberto(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{aberto?.news_title}</DialogTitle>
          </DialogHeader>
          {aberto?.news_published_at && (
            <p className="hf-tabular text-xs text-[var(--text-secondary)]">
              {formatarData(aberto.news_published_at)}
            </p>
          )}
          <p className="max-h-[60vh] overflow-y-auto whitespace-pre-wrap text-sm text-[var(--text-primary)]">
            {aberto?.news_body}
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
