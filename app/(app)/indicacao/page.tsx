'use client'

/**
 * G8.1 — Indique e ganhe.
 *
 * A tela tem UM trabalho: entregar o link pronto para copiar. Tudo o mais é secundário — quem
 * abre aqui já decidiu indicar alguém e quer sair com o link na mão.
 *
 * O que a tela NÃO faz: decidir se uma indicação vale, calcular recompensa, creditar. Isso é do
 * backend (`API-Referral-Me` e o gatilho no `payment_transactions`). Aqui só se mostra o que ele
 * respondeu.
 */

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { KPI } from '@/components/ui/kpi'
import { PageHeader, Section } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { api } from '@/lib/api'
import { useTenant } from '@/contexts/TenantContext'
import { montarLink, resumoEmTexto } from '@/lib/referral'
import { formatBRL } from '@/lib/masks'

interface Indicacao {
  criada_em: string
  status: 'pendente' | 'recompensada' | 'recusada'
  creditos: number | null
}

interface RespostaMe {
  code: string | null
  link: string | null
  habilitado: boolean
  recompensa: number
  minimo: number
  pendentes: number
  recompensadas: number
  creditos_ganhos: number
  indicacoes: Indicacao[]
}

const ROTULO: Record<Indicacao['status'], { texto: string; variant: 'neutral' | 'success' | 'danger' }> = {
  pendente: { texto: 'Aguardando pagamento', variant: 'neutral' },
  recompensada: { texto: 'Crédito recebido', variant: 'success' },
  recusada: { texto: 'Não elegível', variant: 'danger' },
}

export default function IndicacaoPage() {
  const { selectedTenant } = useTenant()
  const [dados, setDados] = useState<RespostaMe | null>(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    if (!selectedTenant) return
    // `atual` resolve um problema de verdade, não só o lint: trocando de tenant depressa, a
    // resposta da chamada ANTERIOR chegaria depois e pintaria o código de indicação do tenant
    // errado na tela.
    let atual = true
    const carregar = async () => {
      setCarregando(true)
      try {
        const r = await api.get<RespostaMe>(
          `/referral/me?tenant_id=${selectedTenant.tenant_id}`,
        )
        if (atual) setDados(r)
      } catch {
        if (atual) toast.error('Não foi possível carregar seu link de indicação')
      } finally {
        if (atual) setCarregando(false)
      }
    }
    void carregar()
    return () => {
      atual = false
    }
  }, [selectedTenant])

  // O backend já manda o link pronto; `montarLink` é o reserva, e serve em preview/localhost,
  // onde o domínio de produção mandaria a pessoa para o lugar errado.
  const link =
    dados?.link ??
    montarLink(dados?.code, typeof window !== 'undefined' ? window.location.origin : undefined)

  const copiar = useCallback(async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Link copiado')
    } catch {
      // `clipboard` falha em http sem TLS e quando a aba não tem foco. O link fica visível no
      // campo ao lado justamente para este caso — selecionar e copiar à mão continua possível.
      toast.error('Não consegui copiar. Selecione o link e copie manualmente.')
    }
  }, [link])

  const colunas: DataTableColumn<Indicacao>[] = [
    {
      key: 'criada_em',
      header: 'Indicado em',
      cell: (r) => (
        <span className="hf-tabular">
          {new Date(r.criada_em).toLocaleDateString('pt-BR')}
        </span>
      ),
      sortValue: (r) => r.criada_em,
      width: 140,
    },
    {
      key: 'status',
      header: 'Situação',
      cell: (r) => <Badge variant={ROTULO[r.status].variant}>{ROTULO[r.status].texto}</Badge>,
      width: 200,
    },
    {
      key: 'creditos',
      header: 'Crédito',
      align: 'right',
      width: 120,
      cell: (r) => (
        <span className="hf-tabular">
          {r.creditos != null ? formatBRL(Number(r.creditos)) : '—'}
        </span>
      ),
      sortValue: (r) => Number(r.creditos ?? 0),
    },
  ]

  return (
    <>
      <PageHeader
        eyebrow="Financeiro"
        title="Indique e ganhe"
        description="Indique outro contador. Quando ele fizer o primeiro pagamento, o crédito cai na sua conta."
      />

      {carregando ? (
        <Skeleton className="h-40 w-full" />
      ) : !dados?.habilitado ? (
        <EmptyState
          icon={<Icon name="users" size={20} />}
          title="Programa indisponível no momento"
          description="O programa de indicação está desativado. Assim que voltar, seu link aparece aqui."
        />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Seu link</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                {/* `readOnly`, não `disabled`: campo desabilitado não deixa selecionar o texto, e
                    selecionar à mão é exatamente o plano B de quando a cópia automática falha. */}
                <Input readOnly value={link} className="flex-1 font-mono text-[12px]" />
                <Button onClick={copiar} disabled={!link}>
                  <Icon name="copy" size={12} /> Copiar link
                </Button>
              </div>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Você recebe{' '}
                <strong className="hf-tabular">{formatBRL(dados.recompensa)}</strong> em créditos
                quando quem você indicou fizer o primeiro pagamento
                {dados.minimo > 0 && (
                  <> de pelo menos <strong className="hf-tabular">{formatBRL(dados.minimo)}</strong></>
                )}
                . O crédito entra automaticamente — não precisa avisar ninguém.
              </p>
            </CardContent>
          </Card>

          <Section title="Suas indicações" description={resumoEmTexto(dados)}>
            <div className="hf-grid-3">
              <KPI label="Aguardando pagamento" value={String(dados.pendentes)} />
              <KPI label="Já renderam crédito" value={String(dados.recompensadas)} />
              <KPI label="Créditos ganhos" value={formatBRL(dados.creditos_ganhos)} />
            </div>

            {dados.indicacoes.length === 0 ? (
              <EmptyState
                icon={<Icon name="users" size={20} />}
                title="Nenhuma indicação ainda"
                description="Mande seu link para quem você acha que usaria o Fiscerto. Você acompanha aqui."
              />
            ) : (
              <DataTable
                data={dados.indicacoes}
                columns={colunas}
                rowKey={(r) => r.criada_em + r.status}
                pageSize={10}
                density="comfortable"
              />
            )}
            {/* Sem nome, e-mail ou CNPJ de quem foi indicado — o backend nem manda esses campos.
                Saber que alguém virou cliente não dá direito aos dados dessa pessoa. */}
          </Section>
        </>
      )}
    </>
  )
}
