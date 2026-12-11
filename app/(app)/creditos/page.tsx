"use client";

/**
 * DT-26 (b) — Compra de créditos de download.
 *
 * O contador cai aqui pelo link do Desktop (app.fiscerto.com/creditos) quando bate no limite de
 * baixas do mês. Informa quantas baixas quer (mínimo 5); o valor em R$ aparece ao lado, vindo do
 * preço que o BACKEND devolve (nunca chumbado). O botão manda a quantidade ao backend, que cria a
 * preference no MercadoPago (recalculando o valor e respeitando a cascata filho→pai) e devolve a
 * URL do checkout, para onde redirecionamos.
 *
 * Regra de ouro: nenhuma regra de negócio aqui. O front exibe e manda a quantidade; o backend cobra
 * e credita (pelo webhook de pagamento aprovado, nunca pelo retorno do navegador).
 */

import * as React from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useTenant } from "@/contexts/TenantContext";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Icon } from "@/components/ui/icon";
import { formatBRL } from "@/lib/masks";
import { enviar } from "@/lib/conversoes";
import {
  calcularValor,
  montarCheckout,
  validarQuantidade,
  MIN_BAIXAS,
  type CreditosInfo,
} from "@/lib/creditos";

interface InfoResp extends CreditosInfo {
  ok: boolean;
  error?: string;
}
// Resposta do payments/create já existente (mesmo que o AddCreditsModal consome).
interface CheckoutResp {
  checkout_url?: string;
}

export default function CreditosPage() {
  const { selectedTenant } = useTenant();
  const tenantId = selectedTenant?.tenant_id;

  const [info, setInfo] = React.useState<CreditosInfo | null>(null);
  const [carregando, setCarregando] = React.useState(true);
  const [quantidade, setQuantidade] = React.useState<number>(MIN_BAIXAS);
  const [enviando, setEnviando] = React.useState(false);
  // O4.4d — o master pode bloquear a compra de créditos (mesmo gate do AddCreditsModal).
  const [bloqueado, setBloqueado] = React.useState(false);

  React.useEffect(() => {
    if (!tenantId) return;
    let cancelado = false;
    setCarregando(true);
    api
      .get<InfoResp>(`/credits/info?tenant_id=${tenantId}`)
      .then((r) => {
        if (cancelado) return;
        if (!r.ok) {
          toast.error(r.error || "Não foi possível carregar seus créditos.");
          return;
        }
        setInfo({ balance: r.balance, unit_price: r.unit_price, included: r.included });
      })
      .catch(() => {
        if (!cancelado) toast.error("Não foi possível carregar seus créditos.");
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [tenantId]);

  React.useEffect(() => {
    api
      .get<{ credits?: { blocked?: boolean } }>("/system-config", { auth: false })
      .then((d) => setBloqueado(d.credits?.blocked === true))
      .catch(() => {});
  }, []);

  const erro = validarQuantidade(quantidade);
  const valor = calcularValor(quantidade, info?.unit_price);

  const comprar = async () => {
    if (!tenantId || erro) return;
    setEnviando(true);
    try {
      // Reusa o payments/create já existente (o mesmo do AddCreditsModal): cria a preference e
      // devolve a URL do checkout. O crédito entra pelo webhook de pagamento aprovado.
      const r = await api.post<CheckoutResp>("/payments/create", montarCheckout(tenantId, valor));
      if (!r.checkout_url) {
        toast.error("Não foi possível iniciar o pagamento.");
        return;
      }
      // G8.2 — intenção de pagar, depois de a cobrança existir (igual ao AddCreditsModal).
      enviar("begin_checkout", { value: valor });
      window.open(r.checkout_url, "_blank");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível iniciar o pagamento.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Comprar créditos"
        description="Créditos pagam as baixas de notas que passam do seu plano (e também a auditoria de produtos). O saldo é em reais."
      />

      <div className="hf-grid-2 max-w-3xl">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Seu plano</CardTitle>
          </CardHeader>
          <CardContent>
            {carregando ? (
              <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                <Spinner size={14} /> Carregando...
              </div>
            ) : info ? (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Saldo atual</dt>
                  <dd className="hf-tabular font-medium">{formatBRL(info.balance)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Baixas incluídas por empresa/mês</dt>
                  <dd className="hf-tabular font-medium">{info.included}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Cada baixa extra</dt>
                  <dd className="hf-tabular font-medium">{formatBRL(info.unit_price)}</dd>
                </div>
              </dl>
            ) : (
              <p className="py-4 text-sm text-muted-foreground">
                Não foi possível carregar os dados do seu plano agora.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Comprar baixas extras</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <Field
                label="Quantidade de baixas"
                required
                error={erro ?? undefined}
                hint={`Mínimo de ${MIN_BAIXAS} baixas.`}
              >
                <Input
                  type="number"
                  min={MIN_BAIXAS}
                  step={1}
                  value={Number.isNaN(quantidade) ? "" : quantidade}
                  onChange={(e) => setQuantidade(parseInt(e.target.value, 10))}
                  aria-invalid={!!erro}
                />
              </Field>

              <div className="flex items-center justify-between rounded-[var(--radius-md)] bg-[var(--bg-surface)] px-3 py-2">
                <span className="text-sm text-muted-foreground">Total a pagar</span>
                <span className="hf-tabular text-lg font-semibold">{formatBRL(valor)}</span>
              </div>

              {bloqueado ? (
                <p className="rounded-[var(--radius-md)] border border-[var(--warning-200)] bg-[var(--warning-50)] px-3 py-2 text-xs text-[var(--warning-800)]">
                  A compra de créditos está temporariamente indisponível. Tente novamente mais tarde.
                </p>
              ) : (
                <>
                  <Button
                    className="w-full"
                    disabled={!!erro || enviando || carregando || !info}
                    onClick={comprar}
                  >
                    {enviando ? <Spinner size={14} /> : <Icon name="creditCard" size={14} />}
                    Ir para o pagamento
                  </Button>

                  <p className="text-xs text-muted-foreground">
                    Você será levado ao checkout do Mercado Pago. O crédito entra no seu saldo assim
                    que o pagamento for aprovado.
                  </p>
                </>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
