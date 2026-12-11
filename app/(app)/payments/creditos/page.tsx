'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/field'
import { Icon } from '@/components/ui/icon'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import { useTenant } from '@/contexts/TenantContext'
import { formatBRL } from '@/lib/masks'
import { usePayments } from '../layout'

type Ledger = NonNullable<ReturnType<typeof usePayments>['data']>['ledger'][number]

/**
 * B5.6 — os lançamentos de estorno entram nesta aba junto com os depósitos.
 *
 * Sem isso o extrato do cliente terminaria em "congelado" e nunca contaria o desfecho: ele veria
 * R$ 100 sumirem do saldo e nenhuma linha explicando. Foi exatamente o motivo de o congelamento
 * virar lançamento no banco, e escondê-lo aqui desfaria a decisão.
 */
const TIPOS_VISIVEIS = new Set(['deposit', 'refund_lock', 'refund_unlock', 'refund_done'])

const ROTULO: Record<string, { texto: string; variant: 'success' | 'warning' | 'neutral' | 'info' }> = {
  deposit: { texto: 'Depósito', variant: 'success' },
  refund_lock: { texto: 'Congelado', variant: 'warning' },
  refund_unlock: { texto: 'Devolvido', variant: 'info' },
  refund_done: { texto: 'Estornado', variant: 'neutral' },
}

function parseLocalDate(dateStr: string): Date {
  if (dateStr && dateStr.length === 10) {
    const [y, m, d] = dateStr.split('-')
    return new Date(Number(y), Number(m) - 1, Number(d))
  }
  return new Date(dateStr)
}

export default function CreditosPage() {
  const router = useRouter()
  const { selectedTenant } = useTenant()
  const { data, loading } = usePayments()
  const rows: Ledger[] = (data?.ledger ?? []).filter((l) => TIPOS_VISIVEIS.has(l.type))

  const [pedindo, setPedindo] = React.useState<Ledger | null>(null)
  const [motivo, setMotivo] = React.useState('')
  const [enviando, setEnviando] = React.useState(false)

  const pedirEstorno = async () => {
    if (!selectedTenant || !pedindo?.reference_id) return
    setEnviando(true)
    try {
      const r = await api.post<{ ok: boolean; motivo?: string; mensagem?: string }>('/refunds/create', {
        tenant_id: selectedTenant.tenant_id,
        payment_id: pedindo.reference_id,
        reason: motivo,
      })
      if (r.ok === false) {
        // O backend distingue os três motivos de recusa; o mais comum é "o crédito já foi usado",
        // e dizer só "não deu" faria o cliente abrir um chamado para descobrir o porquê.
        toast.error(r.mensagem ?? 'Não foi possível pedir o estorno.')
        return
      }
      toast.success('Pedido enviado. O crédito ficou congelado até a análise.')
      setPedindo(null)
      setMotivo('')
      router.push('/payments/estornos')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível pedir o estorno.')
    } finally {
      setEnviando(false)
    }
  }

  const columns: DataTableColumn<Ledger>[] = [
    {
      key: 'date',
      header: 'Data',
      sortValue: (r) => r.date,
      cell: (r) => (
        <span className="hf-tabular text-[var(--text-tertiary)]">
          {parseLocalDate(r.date).toLocaleDateString('pt-BR')}
        </span>
      ),
      width: 120,
    },
    {
      key: 'tipo',
      header: 'Tipo',
      cell: (r) => {
        const t = ROTULO[r.type] ?? { texto: r.type, variant: 'neutral' as const }
        return <Badge variant={t.variant}>{t.texto}</Badge>
      },
      width: 120,
    },
    {
      key: 'amount',
      header: 'Valor',
      sortValue: (r) => r.amount,
      cell: (r) => {
        // `refund_done` vem com 0 de propósito: é marcador, não lançamento — o saldo já saiu no
        // congelamento. Mostrar "R$ 0,00" aqui confundiria; o valor real está na descrição.
        if (r.type === 'refund_done') return <span className="text-[var(--text-tertiary)]">—</span>
        const sai = r.type === 'refund_lock'
        return (
          <span
            className={
              'hf-tabular font-medium ' +
              (sai
                ? 'text-[var(--warning-700)] dark:text-[var(--warning-300)]'
                : 'text-[var(--success-700)] dark:text-[var(--success-300)]')
            }
          >
            {sai ? '− ' : '+ '}
            {formatBRL(r.amount)}
          </span>
        )
      },
      align: 'right',
      width: 130,
    },
    {
      key: 'description',
      header: 'Descrição',
      cell: (r) => r.description || <span className="text-[var(--text-tertiary)]">—</span>,
    },
    {
      key: 'acoes',
      header: '',
      // Só depósito com `reference_id` pode ser estornado: sem o id da compra não há o que pedir.
      // Se a compra não puder mais (prazo, crédito já gasto, pedido em aberto), quem diz é o
      // backend — a tela não tenta adivinhar.
      cell: (r) =>
        r.type === 'deposit' && r.reference_id ? (
          <Button size="xs" variant="outline" onClick={() => { setPedindo(r); setMotivo('') }}>
            Pedir estorno
          </Button>
        ) : null,
      width: 130,
    },
  ]

  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        pageSize={20}
        empty={
          <EmptyState
            icon={<Icon name="dollar" size={20} />}
            title="Nenhum crédito adicionado"
            description="Os depósitos de crédito aparecem aqui após serem registrados."
          />
        }
      />

      <Dialog open={!!pedindo} onOpenChange={(o) => !o && setPedindo(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Pedir estorno</DialogTitle>
            <DialogDescription>
              {pedindo ? formatBRL(pedindo.amount) : ''} voltam para o meio de pagamento usado na compra.
              O crédito fica <strong>congelado</strong> assim que você pedir, e volta se o pedido for
              negado. Só dá para estornar crédito que <strong>ainda está no saldo</strong>, e apenas
              nos <strong>7 dias</strong> seguintes à compra.
            </DialogDescription>
          </DialogHeader>
          <Field label="Por que você quer o estorno?" hint="Ajuda quem vai analisar.">
            <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPedindo(null)} disabled={enviando}>
              Cancelar
            </Button>
            <Button onClick={pedirEstorno} disabled={enviando}>
              {enviando && <Spinner size={12} />} Pedir estorno
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
