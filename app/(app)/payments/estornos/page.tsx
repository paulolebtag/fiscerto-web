'use client'

/**
 * B5.6 — estornos.
 *
 * Duas telas na mesma: o cliente vê os pedidos dele; o admin master vê os de todo mundo e decide.
 * Quem vê o quê é decidido no BACKEND (`refunds/list` usa o flag de master vindo do token) —
 * aqui só escondemos os botões, que é conveniência, não portão.
 *
 * ⚠️ APROVAR REALIZA O ESTORNO (regra do Paulo, 2026-08-26). O encadeamento acontece no
 * BACKEND: o `refunds/decide`, ao aprovar, chama o `refunds/execute` levando o token de quem
 * aprovou. Se fosse a tela a chamar os dois, uma aba fechada no meio deixaria o pedido aprovado
 * com o dinheiro parado — e "quando o estorno acontece" viraria regra morando no navegador.
 *
 * A confirmação antes de aprovar existe porque a ação é irreversível: um clique errado manda
 * dinheiro embora. Ela não muda o fluxo, só evita o acidente.
 *
 * "Tentar de novo" só aparece quando algo quebrou (MercadoPago fora do ar) — não é o caminho
 * normal, é a recuperação.
 */

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { formatBRL } from '@/lib/masks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/field'
import { Icon } from '@/components/ui/icon'
import { PageHeader } from '@/components/ui/page-header'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'

interface Refund {
  refund_id: string
  refund_tenant_id: number
  tenant_name: string | null
  refund_payment_id: string
  refund_amount: number
  refund_status: string
  refund_reason: string | null
  refund_decision_note: string | null
  refund_error: string | null
  refund_created_at: string
  refund_decided_at: string | null
  compra_em: string | null
  pedido_por: string | null
}

interface Resposta {
  refunds: Refund[]
  pendentes: number
  total: number
}

/** Rótulo + cor por status. O texto diz o que ACONTECEU com o dinheiro, não o nome interno. */
const STATUS: Record<string, { label: string; variant: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' }> = {
  requested: { label: 'Aguardando decisão', variant: 'warning' },
  approved: { label: 'Aprovado — estorno não concluído', variant: 'warning' },
  refunding: { label: 'Estornando...', variant: 'info' },
  done: { label: 'Estornado', variant: 'success' },
  denied: { label: 'Negado', variant: 'danger' },
  cancelled: { label: 'Cancelado', variant: 'neutral' },
  failed: { label: 'Falhou na MercadoPago', variant: 'danger' },
}

export default function EstornosPage() {
  const { user } = useAuth()
  const { selectedTenant } = useTenant()
  const [data, setData] = useState<Resposta | null>(null)
  const [loading, setLoading] = useState(true)
  const [agindo, setAgindo] = useState<string | null>(null)
  const [negando, setNegando] = useState<Refund | null>(null)
  const [aprovando, setAprovando] = useState<Refund | null>(null)
  const [nota, setNota] = useState('')

  const isMasterAdmin = !!user?.user_is_master_admin

  const carregar = useCallback(() => {
    if (!selectedTenant) return
    setLoading(true)
    api
      .post<Resposta>('/refunds/list', { tenant_id: selectedTenant.tenant_id })
      .then(setData)
      .catch(() => toast.error('Erro ao carregar os estornos'))
      .finally(() => setLoading(false))
  }, [selectedTenant])

  useEffect(carregar, [carregar])

  const chamar = async (rota: string, corpo: Record<string, unknown>, ok: string) => {
    if (!selectedTenant) return
    setAgindo(String(corpo.refund_id))
    try {
      const r = await api.post<{ ok: boolean; motivo?: string; status?: string; estornado?: boolean | null }>(
        rota,
        { tenant_id: selectedTenant.tenant_id, ...corpo },
      )
      if (r.ok === false) {
        toast.error(
          r.motivo === 'nao_autorizado'
            ? 'Só o admin master pode decidir estornos.'
            : r.motivo === 'nao_estava_aprovado'
              ? 'Este pedido já foi executado por outra pessoa.'
              : r.motivo === 'mercadopago_recusou'
                ? 'A MercadoPago recusou o estorno. O crédito voltou para o cliente.'
                : 'Este pedido já foi decidido por outra pessoa.',
        )
      } else if (r.estornado === false) {
        // Aprovou, mas o dinheiro não saiu. Dizer só "aprovado" aqui seria mentir por omissão.
        toast.warning('Aprovado, mas o estorno não saiu na MercadoPago. Use "Tentar de novo".')
      } else {
        toast.success(ok)
      }
      carregar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível concluir')
    } finally {
      setAgindo(null)
    }
  }

  const colunas: DataTableColumn<Refund>[] = [
    {
      key: 'refund_created_at',
      header: 'Pedido em',
      sortValue: (r) => r.refund_created_at,
      cell: (r) => (
        <span className="hf-tabular text-[var(--text-tertiary)]">
          {new Date(r.refund_created_at).toLocaleDateString('pt-BR')}
        </span>
      ),
      width: 120,
    },
    ...(isMasterAdmin
      ? [
          {
            key: 'tenant_name',
            header: 'Cliente',
            cell: (r: Refund) => r.tenant_name ?? `#${r.refund_tenant_id}`,
          } as DataTableColumn<Refund>,
        ]
      : []),
    {
      key: 'refund_amount',
      header: 'Valor',
      sortValue: (r) => r.refund_amount,
      cell: (r) => <span className="hf-tabular font-medium">{formatBRL(r.refund_amount)}</span>,
      align: 'right',
      width: 130,
    },
    {
      key: 'refund_status',
      header: 'Situação',
      cell: (r) => {
        const s = STATUS[r.refund_status] ?? { label: r.refund_status, variant: 'neutral' as const }
        return (
          <div className="flex flex-col gap-0.5">
            <Badge variant={s.variant}>{s.label}</Badge>
            {r.refund_error ? (
              <span className="text-[11px] text-[var(--danger-700)] dark:text-[var(--danger-300)]">
                {r.refund_error.slice(0, 80)}
              </span>
            ) : null}
            {r.refund_decision_note ? (
              <span className="text-[11px] text-[var(--text-tertiary)]">{r.refund_decision_note}</span>
            ) : null}
          </div>
        )
      },
      width: 210,
    },
    {
      key: 'refund_reason',
      header: 'Motivo',
      cell: (r) => r.refund_reason || <span className="text-[var(--text-tertiary)]">—</span>,
    },
    {
      key: 'acoes',
      header: '',
      cell: (r) => {
        const ocupado = agindo === r.refund_id
        // O cliente só pode desistir enquanto ninguém decidiu.
        if (!isMasterAdmin) {
          return r.refund_status === 'requested' ? (
            <Button
              size="xs"
              variant="outline"
              disabled={ocupado}
              onClick={() => chamar('/refunds/cancel', { refund_id: r.refund_id }, 'Pedido cancelado — o crédito voltou')}
            >
              {ocupado && <Spinner size={10} />} Desistir
            </Button>
          ) : null
        }
        if (r.refund_status === 'requested') {
          return (
            <div className="flex gap-1.5">
              <Button size="xs" disabled={ocupado} onClick={() => setAprovando(r)}>
                {ocupado && <Spinner size={10} />} Aprovar e estornar
              </Button>
              <Button size="xs" variant="outline" disabled={ocupado} onClick={() => { setNegando(r); setNota('') }}>
                Negar
              </Button>
            </div>
          )
        }
        // Recuperação, não caminho normal: o estorno já foi aprovado e a MercadoPago não
        // concluiu. Repetir NÃO re-aprova nada — a chave de idempotência impede pagar duas vezes.
        if (r.refund_status === 'approved' || r.refund_status === 'failed') {
          return (
            <Button
              size="xs"
              variant="outline"
              disabled={ocupado}
              onClick={() => chamar('/refunds/execute', { refund_id: r.refund_id }, 'Estorno concluído')}
            >
              {ocupado && <Spinner size={10} />} Tentar de novo
            </Button>
          )
        }
        return null
      },
      width: 200,
    },
  ]

  const linhas = data?.refunds ?? []

  return (
    <>
      <PageHeader
        title="Estornos"
        description={
          isMasterAdmin
            ? 'Pedidos de devolução de crédito comprado. Aprovar já realiza o estorno na MercadoPago.'
            : 'Seus pedidos de devolução. O crédito fica congelado enquanto o pedido é analisado.'
        }
      />

      {isMasterAdmin && (data?.pendentes ?? 0) > 0 ? (
        <Card className="mb-4">
          <CardContent className="flex items-center gap-2 py-3 text-[13px]">
            <Icon name="alertTriangle" size={14} />
            <span>
              <strong>{data?.pendentes}</strong> pedido(s) esperando sua decisão.
            </span>
          </CardContent>
        </Card>
      ) : null}

      {!loading && linhas.length === 0 ? (
        <EmptyState
          icon={<Icon name="dollar" size={20} />}
          title="Nenhum estorno por aqui"
          description={
            isMasterAdmin
              ? 'Quando um cliente pedir devolução de crédito, o pedido aparece aqui.'
              : 'Para pedir a devolução de uma compra, vá em Créditos e use o botão no lançamento.'
          }
        />
      ) : (
        <DataTable data={linhas} columns={colunas} rowKey={(r) => r.refund_id} loading={loading} pageSize={20} />
      )}

      {/* Aprovar é irreversível: o dinheiro sai agora. A confirmação não muda o fluxo que o
          Paulo pediu — evita o clique errado. */}
      <Dialog open={!!aprovando} onOpenChange={(o) => !o && setAprovando(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Aprovar e estornar</DialogTitle>
            <DialogDescription>
              {aprovando ? formatBRL(aprovando.refund_amount) : ''} de{' '}
              {aprovando?.tenant_name ?? 'cliente'} voltam para o meio de pagamento usado na compra,
              <strong> agora</strong>. O crédito, que está congelado, não volta para ele. Isto não
              tem como desfazer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAprovando(null)}>
              Voltar
            </Button>
            <Button
              onClick={() => {
                const alvo = aprovando
                setAprovando(null)
                if (alvo) {
                  chamar('/refunds/decide', { refund_id: alvo.refund_id, decisao: 'approve' }, 'Estorno realizado')
                }
              }}
            >
              Aprovar e estornar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Negar exige dizer por quê: o cliente vai ler isso, e "negado" sem motivo gera um chamado. */}
      <Dialog open={!!negando} onOpenChange={(o) => !o && setNegando(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Negar o estorno</DialogTitle>
            <DialogDescription>
              O crédito de {negando ? formatBRL(negando.refund_amount) : ''} volta para o cliente na hora.
            </DialogDescription>
          </DialogHeader>
          <Field label="Motivo" hint="O cliente vê este texto.">
            <Textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={3} maxLength={500} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNegando(null)}>
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={!nota.trim()}
              onClick={() => {
                const alvo = negando
                setNegando(null)
                if (alvo) {
                  chamar('/refunds/decide', { refund_id: alvo.refund_id, decisao: 'deny', nota }, 'Pedido negado — o crédito voltou')
                }
              }}
            >
              Negar e devolver o crédito
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
