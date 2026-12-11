'use client'

import * as React from 'react'
import Link from 'next/link'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Spinner } from '@/components/ui/spinner'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  ItemCard,
  productImageUrl,
  type ReviewItem,
  type ReviewViewData,
} from '@/components/fiscal-audit/ReviewView'
import { RejectItemSheet, type RejectableItem } from '@/components/fiscal-audit/RejectItemSheet'
import { ConfrontoDeclarado } from '@/components/companies/ConfrontoDeclarado'
import { api } from '@/lib/api'

/**
 * (CAT-06) O painel lateral do produto auditado — pedido do Paulo, 28/09.
 *
 * Por que um painel e não uma página: o contador está varrendo uma lista de milhares de produtos
 * e quer resolver UM sem perder onde estava. Mandá-lo para a auditoria funciona, mas ele volta
 * para a página 1 sem a seleção — o que na prática significa nunca mais conferir nenhum.
 *
 * POR QUE ELE REUSA O `ItemCard` DA TELA DE REVISÃO, e não uma versão resumida:
 * o Paulo pediu "todos os dados e todas as ações". Reescrever isso aqui criaria uma segunda régua
 * de auditoria — e a segunda régua sempre fica para trás: a pergunta do motor ganha um formato
 * novo, o aprovar ganha uma condição nova, e o painel silenciosamente passa a julgar diferente da
 * tela principal. Um item auditado tem que se comportar igual, seja onde for aberto.
 */

export type AuditoriaDoProduto = {
  audit_id: string | null
  ncm: string | null
  ncm_origem: string | null
  categoria: string | null
  adequacao: number | null
  cobrado: number | null
}

export type ProdutoParaOPainel = {
  chave: string
  descricao: string
  incoerente: boolean
  ja_auditado: boolean
  ultima_auditoria: string | null
  auditoria: AuditoriaDoProduto | null
}

export function ProdutoAuditoriaSheet({
  produto,
  tenantId,
  onOpenChange,
  onMudou,
}: {
  produto: ProdutoParaOPainel | null
  tenantId: number
  onOpenChange: (aberto: boolean) => void
  /** O painel mexeu no item (aprovou, reprovou, aplicou NCM) — a lista lá fora precisa saber. */
  onMudou?: () => void
}) {
  const auditId = produto?.auditoria?.audit_id ?? null

  const [dados, setDados] = React.useState<ReviewViewData | null>(null)
  const [carregando, setCarregando] = React.useState(false)
  const [recarregar, setRecarregar] = React.useState(0)
  const [reprovando, setReprovando] = React.useState<RejectableItem | null>(null)

  React.useEffect(() => {
    if (!auditId || !tenantId) {
      setDados(null)
      return
    }
    let cancelado = false
    setCarregando(true)
    api
      .get<ReviewViewData>(`/fiscal-audit/get?audit_id=${auditId}&tenant_id=${tenantId}`)
      .then((d) => {
        if (!cancelado) setDados(d)
      })
      .catch((e) => {
        if (!cancelado) {
          setDados(null)
          toast.error(e instanceof Error ? e.message : 'Não consegui abrir esta auditoria')
        }
      })
      .finally(() => {
        if (!cancelado) setCarregando(false)
      })
    return () => {
      cancelado = true
    }
  }, [auditId, tenantId, recarregar])

  /**
   * Qual dos itens da auditoria é ESTE produto.
   *
   * Uma auditoria de catálogo tem N produtos, e o contador clicou em um. Comparo pela chave
   * normalizada (o `item_dedup_key` é gravado com ela) e caio na descrição como reserva, para
   * auditoria antiga que não tem a chave preenchida.
   */
  const item: ReviewItem | null = React.useMemo(() => {
    const itens = dados?.items ?? []
    if (!produto || itens.length === 0) return null
    const alvo = produto.chave.trim().toUpperCase()
    return (
      itens.find((i) => (i.item_xprod ?? '').trim().toUpperCase() === alvo) ??
      (itens.length === 1 ? itens[0] : null)
    )
  }, [dados, produto])

  const avisarERecarregar = () => {
    setRecarregar((k) => k + 1)
    onMudou?.()
  }

  return (
    <>
      <Sheet open={!!produto} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="w-full sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>{produto?.descricao ?? 'Produto'}</SheetTitle>
            <SheetDescription>
              {produto?.ultima_auditoria
                ? `Auditado em ${new Date(produto.ultima_auditoria).toLocaleDateString('pt-BR')}`
                : 'Resultado da auditoria deste produto.'}
            </SheetDescription>
          </SheetHeader>

          <SheetBody>
            {!produto?.ja_auditado ? (
              <p className="text-[13px] text-[var(--text-secondary)]">
                Este produto ainda não foi auditado.
              </p>
            ) : !auditId ? (
              /* Produto migrado do modelo antigo (por nota) pode não ter a auditoria apontada.
                 Dizer isso é melhor do que mostrar um painel vazio que parece defeito. */
              <p className="text-[13px] text-[var(--text-secondary)]">
                Este produto foi auditado antes do controle por produto, então não há uma auditoria
                individual para abrir. Ele aparece no relatório da empresa.
              </p>
            ) : carregando ? (
              <div className="flex items-center gap-2 py-8 text-sm text-[var(--text-secondary)]">
                <Spinner size={14} /> Carregando a auditoria…
              </div>
            ) : !item ? (
              <div className="flex flex-col gap-3">
                <p className="text-[13px] text-[var(--text-secondary)]">
                  Não localizei este produto dentro da auditoria.
                </p>
                <Button asChild variant="outline" size="sm" className="self-start">
                  <Link href={`/audits/${auditId}`}>
                    <Icon name="external" size={12} /> Abrir a auditoria completa
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {/* Primeiro o confronto: a pergunta do contador é "o que eu declaro e o que
                    deveria ser". O método do motor vem depois, no cartão. */}
                <ConfrontoDeclarado itemId={item.item_id} tenantId={tenantId} />

                {/* O MESMO cartão da tela de revisão: os dados apurados, a pergunta do motor
                    quando existe, as sugestões e as ações. */}
                <ItemCard
                  item={item}
                  auditId={auditId}
                  category={item.item_eval_category ?? 'needs_review'}
                  tenantId={tenantId}
                  imageUrl={productImageUrl(item.item_cean)}
                  onApprove={avisarERecarregar}
                  onRequestReject={(it) => setReprovando(it as RejectableItem)}
                  onApplied={avisarERecarregar}
                  onIgnore={avisarERecarregar}
                />

                <Button asChild variant="outline" size="sm" className="self-start">
                  <Link href={`/audits/${auditId}`}>
                    <Icon name="external" size={12} /> Abrir a auditoria completa
                  </Link>
                </Button>
              </div>
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>

      {/* A reprovação tem painel próprio (formulário com justificativa) e vive fora do Sheet de
          cima: dois Sheets aninhados brigam pelo foco e pelo ESC. */}
      <RejectItemSheet
        open={!!reprovando}
        item={reprovando}
        auditId={auditId ?? ''}
        onOpenChange={(aberto) => {
          if (!aberto) setReprovando(null)
        }}
        onRejected={() => {
          setReprovando(null)
          avisarERecarregar()
        }}
      />
    </>
  )
}
