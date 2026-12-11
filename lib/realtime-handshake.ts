/**
 * A2.6b — o que o navegador manda no handshake do WebSocket.
 *
 * Extraído do `RealtimeProvider` pelo mesmo motivo que o `parseEvent` foi: dá para testar sem
 * subir um WebSocket. E aqui o que se testa não é formatação — é a **regra de segurança**: o
 * handshake manda um ticket efêmero e **nunca** o token de sessão.
 *
 * Contexto: o token vale 72h e abre a API inteira. Ele atravessava um segundo serviço (a
 * `HubFiscal.Api`) e podia parar num log de conexão. O ticket vale ~60s, vale uma vez e só serve
 * para entrar na sala do tenant.
 */

export interface SubscribePayload {
  type: "subscribe";
  ticket: string;
  tenant_id: number;
  tenant_uid: string | null;
}

/**
 * Monta o `subscribe`. Devolve `null` quando falta o essencial — e quem chama **não conecta**.
 *
 * Sem ticket não há degradação graciosa: mandar o token "só desta vez" anularia o item inteiro,
 * porque bastaria derrubar a emissão para a credencial forte voltar a trafegar.
 */
export function montarSubscribe(
  ticket: string | null | undefined,
  tenantId: number | null | undefined,
  tenantUid: string | null | undefined,
): SubscribePayload | null {
  const t = (ticket ?? "").trim();
  if (!t) return null;
  if (tenantId == null || !Number.isFinite(tenantId) || tenantId <= 0) return null;
  return {
    type: "subscribe",
    ticket: t,
    // O tenant vai como PEDIDO. Quem decide é o backend — a Api usa o tenant que volta do N8N,
    // nunca este. Mandar é só para o caso de o usuário ter mais de um.
    tenant_id: tenantId,
    tenant_uid: tenantUid ?? null,
  };
}

/** Espera do backoff de reconexão: dobra até 30s. Extraído junto por ser a outra metade testável. */
export function esperaDoBackoff(tentativa: number): number {
  const n = Math.max(0, Math.floor(tentativa));
  return Math.min(30000, 1000 * 2 ** Math.min(n, 5));
}
