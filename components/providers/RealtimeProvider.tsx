"use client";

import * as React from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { parseEvent, type RealtimeEvent, type RealtimeKind } from "@/lib/realtime-events";
import { esperaDoBackoff, montarSubscribe } from "@/lib/realtime-handshake";
import { useTenant } from "@/contexts/TenantContext";

/**
 * Feat-26 — canal realtime da WEB (event-driven, nunca polling).
 *
 * O navegador abre um WebSocket com a Api (broker) e assina a "sala" do tenant. Quando um flow N8N
 * escreve, ele dispara `notify-data-change` → a Api empurra `DataChangedNotification{kind, company_id}`
 * também para os browsers → aqui invalidamos e as telas re-buscam na hora. Espelha o Feat-25 (que já
 * empurra para os Desktops). Ver PLANO_PARIDADE_DESKTOP_SYNC.md (Bloco A) e UPGRADE §7 (Proposta P6).
 *
 * Contrato do canal (a Api implementa — enquanto não existir, este provider fica em NO-OP):
 *   - URL: env `NEXT_PUBLIC_REALTIME_URL` (ex.: wss://<api>/ws/browser). Ausente → não conecta.
 *   - Ao abrir, envia: { type: 'subscribe', ticket, tenant_id, tenant_uid } — o `ticket` (A2.6b)
 *     é pedido antes, em `POST /auth/ws-ticket`, e vale ~60s e uma vez só. A Api ainda aceita
 *     `token` (fase 1) para não derrubar aba antiga durante o deploy.
 *   - Recebe:          { type: 'data-changed', kind, company_id? }.
 *   - `kind: 'credits'` (U7.8b) e SO do navegador: o Desktop nao tem barrinha de saldo,
 *     entao esse evento nao passa pelo enum protobuf e nao mexe no contrato §7.
 */

// `RealtimeKind`, `RealtimeEvent` e `parseEvent` vivem em `lib/realtime-events.ts` — extraidos
// para poder testar o descarte de lixo do canal (U7.8b). Reexporto para nao quebrar quem importa daqui.
export type { RealtimeEvent, RealtimeKind };

type Handler = (evt: RealtimeEvent) => void;

interface RealtimeContextValue {
  subscribe: (kind: RealtimeKind, handler: Handler) => () => void;
  connected: boolean;
}

const RealtimeContext = React.createContext<RealtimeContextValue | null>(null);

const REALTIME_URL = process.env.NEXT_PUBLIC_REALTIME_URL;

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { authenticated } = useAuth();
  const { selectedTenant } = useTenant();
  const tenantId = selectedTenant?.tenant_id ?? null;
  const tenantUid = selectedTenant?.tenant_uid ?? null;

  // Registro de handlers por kind — estável (ref) para handlers instáveis não re-assinarem o WS.
  const handlersRef = React.useRef<Map<RealtimeKind, Set<Handler>>>(new Map());
  const [connected, setConnected] = React.useState(false);

  const subscribe = React.useCallback((kind: RealtimeKind, handler: Handler) => {
    let set = handlersRef.current.get(kind);
    if (!set) {
      set = new Set();
      handlersRef.current.set(kind, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }, []);

  React.useEffect(() => {
    // NO-OP até a Api expor o canal e a env estar setada, ou enquanto não houver sessão/tenant.
    if (!REALTIME_URL || !authenticated || !tenantId) return;

    let ws: WebSocket | null = null;
    let closed = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const scheduleReconnect = () => {
      if (closed) return;
      retry += 1;
      timer = setTimeout(connect, esperaDoBackoff(retry));
    };

    // A2.6b — o handshake passa a usar um TICKET efêmero em vez do token de sessão.
    //
    // O token vale 72h e abre a API inteira; ele atravessava um segundo serviço (a Api) e podia
    // parar num log de conexão. O ticket vale ~60s, vale uma vez e só serve para entrar na sala:
    // vazado, não vale nada. A autorização em si não muda — quem decide o tenant continua sendo
    // o backend, nunca o que o navegador alega.
    //
    // Falhou em pegar o ticket? **Não cai para o token.** Reconecta e tenta de novo. Cair para a
    // credencial forte no erro anularia o item: bastaria derrubar esta chamada para o token
    // voltar a trafegar.
    async function pegarTicket(): Promise<string | null> {
      try {
        const r = await api.post<{ ticket?: string }>("/auth/ws-ticket", {
          tenant_id: tenantId,
          tenant_uid: tenantUid,
        });
        return r?.ticket ?? null;
      } catch {
        return null;
      }
    }

    async function connect() {
      if (closed) return;
      const ticket = await pegarTicket();
      if (closed) return;
      if (!ticket) {
        scheduleReconnect();
        return;
      }
      try {
        ws = new WebSocket(REALTIME_URL as string);
      } catch {
        scheduleReconnect();
        return;
      }
      ws.onopen = () => {
        retry = 0;
        setConnected(true);
        const payload = montarSubscribe(ticket, tenantId, tenantUid);
        if (!payload) {
          // Não deveria acontecer (o ticket já foi checado), mas conectar sem subscribe válido
          // deixaria o socket pendurado até o timeout da Api.
          ws?.close();
          return;
        }
        ws?.send(JSON.stringify(payload));
      };
      ws.onmessage = (e: MessageEvent) => {
        const evt = parseEvent(e.data);
        if (!evt) return;
        const set = handlersRef.current.get(evt.kind);
        set?.forEach((h) => {
          try {
            h(evt);
          } catch {
            /* handler não deve derrubar o canal */
          }
        });
      };
      ws.onclose = () => {
        setConnected(false);
        scheduleReconnect();
      };
      ws.onerror = () => {
        try {
          ws?.close();
        } catch {
          /* noop */
        }
      };
    }

    connect();
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        /* noop */
      }
      setConnected(false);
    };
  }, [authenticated, tenantId, tenantUid]);

  const value = React.useMemo<RealtimeContextValue>(
    () => ({ subscribe, connected }),
    [subscribe, connected],
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

/**
 * Assina eventos realtime de um `kind` e roda `handler` (ex.: refetch) quando algo muda naquele domínio.
 * O handler pode ser instável (recriado a cada render) — usamos ref, sem re-assinar o WS.
 */
export function useRealtimeInvalidation(kind: RealtimeKind, handler: Handler) {
  const ctx = React.useContext(RealtimeContext);
  const handlerRef = React.useRef(handler);
  // Mantém a ref fresca sem mutar durante o render (regra react-hooks/refs).
  React.useEffect(() => {
    handlerRef.current = handler;
  });

  React.useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe(kind, (evt) => handlerRef.current(evt));
  }, [ctx, kind]);
}

export function useRealtimeConnected(): boolean {
  return React.useContext(RealtimeContext)?.connected ?? false;
}
