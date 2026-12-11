"use client";

import * as React from "react";
import { api } from "@/lib/api";
import { useTenant } from "@/contexts/TenantContext";
import { useRealtimeInvalidation } from "@/components/providers/RealtimeProvider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

// Rede de segurança do progresso: re-busca a cada 4s enquanto avalia (o WS pode perder eventos),
// e desiste do spinner após ~3min para não "carregar infinito" caso o backend não feche.
const POLL_MS = 4000;
const MAX_POLLS = 45; // ~3 min

interface ProgressData {
  done: number;
  total: number;
  pct: number;
  eta_seconds: number;
  status: string;
}

// Traduz o status cru do backend (processing/pending/...) para PT — mesmos rótulos da lista de auditorias.
const STATUS_PT: Record<string, string> = {
  pending: "Pendente",
  processing: "Processando",
  evaluated: "Pronta para revisão",
  reviewed: "Finalizada",
  error: "Erro",
  archived: "Arquivada",
};
function statusPt(status: string | undefined): string {
  if (!status) return "—";
  return STATUS_PT[status] ?? status;
}

function fmtEta(seconds: number | undefined): string {
  if (!seconds || seconds < 1) return "alguns instantes";
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r}s`;
  if (r === 0) return `${m}min`;
  return `${m}min ${r}s`;
}

export interface ProgressViewProps {
  auditId: string;
  onFinished?: () => void;
}

/**
 * Tela de progresso da avaliação automática.
 *
 * U7.7 — event-driven: o motor avisa a cada item concluído (`kind=audit` pelo canal WS) e esta
 * tela re-busca. O botão "Recarregar" saiu: pedir para o usuário atualizar à mão era admitir
 * que o sistema sabe da mudança e não conta.
 *
 * Sem polling de propósito: uma auditoria de 500 itens com vários usuários olhando viraria
 * milhares de consultas por minuto para exibir um número que quase nunca muda.
 *
 * Quando status muda para 'evaluated'/'reviewed', dispara onFinished.
 */
export function ProgressView({ auditId, onFinished }: ProgressViewProps) {
  const { selectedTenant } = useTenant();
  const tenantId = selectedTenant?.tenant_id;
  const [data, setData] = React.useState<ProgressData | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [demorou, setDemorou] = React.useState(false);
  const pollsRef = React.useRef(0);

  const fetchProgress = React.useCallback(async () => {
    if (!tenantId) return;
    setError(null);
    try {
      const res = await api.get<ProgressData>(
        `/fiscal-audit/progress?audit_id=${auditId}&tenant_id=${tenantId}`
      );
      setData(res);
      if (
        (res.status === "evaluated" || res.status === "reviewed") &&
        onFinished
      ) {
        onFinished();
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erro ao carregar progresso");
    }
  }, [auditId, tenantId, onFinished]);

  React.useEffect(() => {
    fetchProgress();
  }, [fetchProgress]);

  // U7.7 — o motor avisa a cada item avaliado; aqui só re-buscamos. É no-op quando não há
  // provider/conexão, então a tela continua funcionando (com a busca inicial) sem o WS.
  useRealtimeInvalidation("audit", fetchProgress);

  // A avaliação está em andamento até o status virar 'evaluated'/'reviewed'. Enquanto roda, o
  // usuário SEMPRE vê movimento — um spinner girando — mesmo entre um evento e outro do WS (que
  // são esparsos: sem isso a barra fica parada e parece travada). Antes do 1º item concluído a
  // barra é indeterminada (anima sozinha); a partir daí mostra o % real.
  const finished = data?.status === "evaluated" || data?.status === "reviewed";
  const running = !finished;
  const semProgressoAinda = !data || (data.done ?? 0) === 0;

  // Rede de segurança: os eventos do WS chegam em rajada (vários itens avaliam quase juntos) e
  // podem se perder — sem isto a barra congela e PARECE travada mesmo com a auditoria já
  // concluída no backend. Enquanto roda, re-buscamos a cada POLL_MS; paramos ao terminar, ao
  // desmontar, ou após MAX_POLLS (aí mostramos um aviso com botão, em vez de girar para sempre).
  React.useEffect(() => {
    if (finished || demorou) return;
    const id = setInterval(() => {
      pollsRef.current += 1;
      if (pollsRef.current > MAX_POLLS) {
        setDemorou(true);
        return;
      }
      void fetchProgress();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [finished, demorou, fetchProgress]);

  const verificarAgora = () => {
    pollsRef.current = 0;
    setDemorou(false);
    void fetchProgress();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        {running && !demorou && <Spinner size={22} className="text-[var(--primary-600)]" />}
        <div>
          <h1 className="text-2xl font-bold">
            {finished ? "Auditoria avaliada" : "Avaliando auditoria..."}
          </h1>
          <p className="text-sm text-muted-foreground">
            {finished
              ? "A comparação com a base de produtos foi concluída."
              : "Os itens estão sendo comparados com a base de produtos."}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Progresso da avaliação</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Progress
            value={data?.pct ?? 0}
            tone={finished ? "success" : "primary"}
            indeterminate={running && semProgressoAinda && !demorou}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">
              <strong className="text-foreground">{data?.done ?? 0}</strong> de{" "}
              <strong className="text-foreground">{data?.total ?? 0}</strong>{" "}
              itens avaliados
            </span>
            <span className="text-base font-semibold">
              {data?.pct != null ? `${data.pct}%` : "—"}
            </span>
          </div>

          <div className="text-xs text-muted-foreground">
            Tempo estimado restante:{" "}
            <strong className="text-foreground">
              {data?.eta_seconds != null ? fmtEta(data.eta_seconds) : "—"}
            </strong>
          </div>

          {error && (
            <div className="text-xs text-[var(--danger-700)]">{error}</div>
          )}

          {/* Feedback constante de que está trabalhando: enquanto roda, o spinner gira sempre —
              não só no instante da re-busca. É o que tira a sensação de "travou". */}
          {!demorou && (
            <div className="flex items-center gap-2 pt-1 text-[11px] text-[var(--text-tertiary)]">
              {running && <Spinner size={11} className="text-[var(--primary-600)]" />}
              <span>
                {running ? "Processando itens…" : "Concluído"} · Status: {statusPt(data?.status)}
              </span>
            </div>
          )}

          {/* Caso raro: passou o tempo máximo sem fechar. Em vez de girar para sempre (o que
              PARECE travado), damos uma saída clara — a avaliação costuma já estar pronta. */}
          {demorou && !finished && (
            <div className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--warning-600)_25%,transparent)] bg-[var(--surface-warning)] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2">
                <Icon name="alertTriangle" size={15} className="mt-0.5 shrink-0 text-[var(--warning-600)]" />
                <p className="text-[12.5px] leading-snug text-[var(--text-secondary)]">
                  A avaliação está demorando mais que o normal. Ela costuma já estar pronta — clique
                  para verificar.
                </p>
              </div>
              <Button size="sm" onClick={verificarAgora} className="shrink-0">
                <Icon name="refresh" size={12} /> Verificar agora
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
