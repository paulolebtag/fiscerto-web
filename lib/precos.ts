/**
 * B5.5 — preços efetivos do tenant.
 *
 * ⚠️ Este arquivo NÃO contém preço nenhum, e isso é o item inteiro. Um número aqui viraria a
 * segunda fonte da verdade: no dia em que o master mudasse a tabela, a tela continuaria mostrando
 * o valor antigo e o extrato cobraria o novo. Preço que mente é pior que preço ausente.
 *
 * Por isso também não há fallback. Quando o backend não sabe dizer o preço, a tela mostra "—".
 *
 * A cascata (global → tenant → revenda do pai) é resolvida pelas MESMAS funções que cobram
 * (`resolve_audit_item_price` / `resolve_billing_rates`), dentro do flow `API-Billing-Pricing`.
 */

import { api } from './api'
import { formatBRL } from './masks'

/** Espelha a resposta de `POST /billing/pricing`. Números já chegam como number. */
export interface Precos {
  ok: boolean
  motivo?: string
  /** de qual bolso sai: 'tenant' (próprio) ou 'child_relationship' (crédito do vínculo) */
  payer_kind?: string
  /** por produto auditado — o que ESTE tenant paga (revenda, não o custo do pai) */
  audit_item_price?: number | null
  base_fee?: number | null
  download_fee?: number | null
  has_download_addon?: boolean
  max_companies?: number | null
  extra_company_fee?: number | null
  included_downloads?: number | null
  extra_download_fee?: number | null
}

export function buscarPrecos(tenantId: number): Promise<Precos> {
  return api.post<Precos>('/billing/pricing', { tenant_id: tenantId })
}

/**
 * Valor para exibição. `null`/`undefined` viram travessão — nunca "R$ 0,00", que o usuário
 * leria como "é de graça".
 */
export function precoLegivel(v: number | null | undefined): string {
  return (v === null || v === undefined || Number.isNaN(v)) ? '—' : formatBRL(v)
}

/** Quantidade para exibição (empresas incluídas, downloads inclusos). */
export function quantidadeLegivel(v: number | null | undefined): string {
  return (v === null || v === undefined || Number.isNaN(v)) ? '—' : String(v)
}

/** Quem paga a conta, em português. */
export function quemPaga(payerKind: string | undefined): string {
  if (payerKind === 'child_relationship') return 'Crédito do vínculo com o escritório'
  if (payerKind === 'tenant') return 'Saldo da sua conta'
  return '—'
}
