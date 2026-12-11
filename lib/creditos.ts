/**
 * DT-26 (b) — lógica pura da tela de compra de créditos.
 *
 * Decisões do Paulo (09/10): saldo único em R$, quantidade em BAIXAS, mínimo 5, cascata filho→pai.
 * Regra de ouro: o front só EXIBE o preço que o backend devolveu e MANDA a quantidade — quem
 * multiplica de verdade, cobra e credita é o backend (respeitando a cascata). Nada aqui decide preço.
 */

/** Mínimo de baixas por compra (decisão do Paulo). Espelhado no backend. */
export const MIN_BAIXAS = 5;

export interface CreditosInfo {
  /** saldo atual em R$ (tenant_credits). */
  balance: number;
  /** preço de uma baixa extra em R$ (download_resale do backend). */
  unit_price: number;
  /** baixas incluídas no plano por empresa/mês. */
  included: number;
}

/** Valor em R$ de comprar `quantidade` baixas ao `unitPrice` do backend. Preço ausente → 0. */
export function calcularValor(quantidade: number, unitPrice: number | null | undefined): number {
  if (unitPrice == null || !Number.isFinite(unitPrice) || unitPrice < 0) return 0;
  if (!Number.isFinite(quantidade) || quantidade <= 0) return 0;
  return Math.round(quantidade * unitPrice * 100) / 100;
}

/** Valida a quantidade de UX (o backend revalida). Retorna null quando ok, ou a mensagem de erro. */
export function validarQuantidade(quantidade: number): string | null {
  if (!Number.isInteger(quantidade)) return "Informe uma quantidade inteira de baixas.";
  if (quantidade < MIN_BAIXAS) return `O mínimo é ${MIN_BAIXAS} baixas por compra.`;
  return null;
}

export interface CheckoutBody {
  tenant_id: number;
  amount: number;
}

/**
 * Corpo do pedido ao `payments/create` já existente (o mesmo que o AddCreditsModal usa): tenant +
 * valor em R$. O valor é `quantidade × unit_price` (unit_price veio do backend); você paga esse
 * valor e recebe o MESMO valor em crédito (saldo em R$), então não há regra de negócio arriscada
 * no front — só aritmética de exibição. O crédito entra pelo webhook de pagamento aprovado.
 */
export function montarCheckout(tenantId: number, valor: number): CheckoutBody {
  return { tenant_id: tenantId, amount: valor };
}
