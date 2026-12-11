'use client'

/**
 * Saúde dos downloads (só admin master) — pedido do Paulo, 28/09.
 *
 * POR QUE ESTA TELA EXISTE
 * O captcha da SEFAZ é resolvido por um serviço TERCEIRO (anti-captcha.com). Quando ele para, nós
 * paramos junto — e ninguém fica sabendo: o contador vê um download estranho e, no melhor caso,
 * liga. Esta tela é para enxergar isso de dentro e correr atrás do fornecedor.
 *
 * DUAS LISTAS, E A SEGUNDA É A QUE IMPORTA MAIS
 *  1. Os ERROS, por causa e por culpa (nossa / do contador / da SEFAZ).
 *  2. Os SUCESSOS VAZIOS — download que terminou bem e trouxe zero notas.
 *
 * A segunda nasceu do 28/09: três downloads de agosto inteiro voltaram "Concluído, 0 notas" para
 * uma empresa que emite ~216 notas por dia. Nenhum tinha código de erro — eram falhas disfarçadas
 * de sucesso, invisíveis em qualquer lugar do sistema. O quarto, já corrigido, trouxe 7.550.
 * Um erro visível é um problema; um erro invisível é um problema que ninguém vai resolver.
 */

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'

import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon } from '@/components/ui/icon'
import { KPI } from '@/components/ui/kpi'
import { PageHeader, Section } from '@/components/ui/page-header'
import { Spinner } from '@/components/ui/spinner'
import { ToggleGroup } from '@/components/ui/toggle-group'

type Resumo = {
  total: number
  concluidos: number
  falhados: number
  vazios: number
  captcha: number
}

type LinhaErro = {
  codigo: string
  titulo: string | null
  culpa: string | null
  qtd: number
  ultima: string
}

type LinhaVazio = {
  id: string
  company_nome: string | null
  tenant_name: string | null
  de: string | null
  ate: string | null
  metodo: string | null
  quando: string
}

type Resposta = {
  ok: boolean
  dias: number
  resumo: Resumo
  erros: LinhaErro[]
  vazios: LinhaVazio[]
}

const DIAS = [
  { value: '1', label: 'Hoje' },
  { value: '7', label: '7 dias' },
  { value: '30', label: '30 dias' },
]

const fmtData = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—'

const fmtDia = (iso: string | null) =>
  iso ? new Date(iso + (iso.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('pt-BR') : '—'

/** De quem é a culpa, em uma palavra e com a cor certa. */
function selosDeCulpa(culpa: string | null) {
  const c = (culpa ?? '').toLowerCase()
  if (c === 'sistema') return <Badge variant="danger">Nossa</Badge>
  if (c === 'sefaz') return <Badge variant="warning">SEFAZ</Badge>
  if (c === 'usuario') return <Badge variant="neutral">Do contador</Badge>
  return <Badge variant="neutral">—</Badge>
}

export default function SaudeDosDownloadsPage() {
  const { user } = useAuth()
  const ehMaster = !!user?.user_is_master_admin

  const [dias, setDias] = useState('7')
  const [dados, setDados] = useState<Resposta | null>(null)
  const [carregando, setCarregando] = useState(true)

  const carregar = useCallback(() => {
    setCarregando(true)
    api
      .get<Resposta>(`/downloads-health?dias=${dias}`)
      .then(setDados)
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Erro ao carregar'))
      .finally(() => setCarregando(false))
  }, [dias])

  useEffect(() => {
    if (ehMaster) carregar()
  }, [ehMaster, carregar])

  if (!ehMaster) {
    return (
      <EmptyState
        title="Área restrita"
        description="Esta tela mostra a saúde da plataforma e é só para administradores do sistema."
      />
    )
  }

  const r = dados?.resumo
  const temCaptcha = (r?.captcha ?? 0) > 0
  const temVazios = (r?.vazios ?? 0) > 0

  const colunasErro: DataTableColumn<LinhaErro>[] = [
    { key: 'culpa', header: 'De quem', cell: (l) => selosDeCulpa(l.culpa), width: 120 },
    { key: 'titulo', header: 'O que aconteceu', cell: (l) => l.titulo || l.codigo },
    {
      key: 'codigo',
      header: 'Código',
      cell: (l) => <span className="hf-mono text-[12px]">{l.codigo}</span>,
      width: 220,
    },
    {
      key: 'qtd',
      header: 'Vezes',
      cell: (l) => <span className="hf-tabular">{l.qtd}</span>,
      sortValue: (l) => l.qtd,
      align: 'right',
      width: 90,
    },
    { key: 'ultima', header: 'Última', cell: (l) => fmtData(l.ultima), width: 140 },
  ]

  const colunasVazio: DataTableColumn<LinhaVazio>[] = [
    { key: 'company_nome', header: 'Cliente', cell: (l) => l.company_nome || '—' },
    { key: 'tenant_name', header: 'Contabilidade', cell: (l) => l.tenant_name || '—', width: 200 },
    {
      key: 'periodo',
      header: 'Período pedido',
      cell: (l) => `${fmtDia(l.de)} – ${fmtDia(l.ate)}`,
      width: 200,
    },
    { key: 'metodo', header: 'Método', cell: (l) => l.metodo || '—', width: 140 },
    { key: 'quando', header: 'Quando', cell: (l) => fmtData(l.quando), width: 140 },
  ]

  return (
    <>
      <PageHeader
        eyebrow="Plataforma"
        title="Saúde dos downloads"
        description="Como está o serviço de captcha e o que voltou vazio sem explicação."
        actions={
          <div className="flex items-center gap-2">
            <ToggleGroup value={dias} onValueChange={setDias} options={DIAS} />
            <Button variant="outline" size="sm" onClick={carregar} disabled={carregando}>
              {carregando ? <Spinner size={12} /> : <Icon name="refresh" size={12} />} Atualizar
            </Button>
          </div>
        }
      />

      {carregando && !dados ? (
        <div className="flex items-center gap-2 py-8 text-sm text-[var(--text-secondary)]">
          <Spinner size={14} /> Carregando…
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="hf-grid-4">
            <KPI label="Downloads no período" value={(r?.total ?? 0).toLocaleString('pt-BR')} />
            <KPI label="Concluídos" value={(r?.concluidos ?? 0).toLocaleString('pt-BR')} />
            <KPI label="Falharam" value={(r?.falhados ?? 0).toLocaleString('pt-BR')} />
            {/* O KPI que ninguém tinha: terminou "bem" e não trouxe nada. */}
            <KPI
              label="Terminaram vazios"
              value={(r?.vazios ?? 0).toLocaleString('pt-BR')}
              subtle={temVazios ? 'Vale conferir um a um' : undefined}
            />
          </div>

          {temCaptcha && (
            /* O captcha é serviço de terceiro: quando ele cai, nós caímos junto e a culpa chega
               ao contador como se fosse nossa. Merece um aviso próprio, não uma linha na tabela. */
            <div className="rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-warning)] p-4 text-[var(--on-warning)]">
              <div className="flex items-start gap-2">
                <Icon name="alertTriangle" size={16} />
                <div>
                  <p className="text-[13px] font-medium">
                    {r?.captcha} download(s) falharam na verificação de segurança
                  </p>
                  <p className="text-[12px] opacity-90">
                    Isso é o anti-captcha.com, que é serviço de terceiro. Vale checar o saldo e o
                    status do fornecedor — enquanto ele não responde, nenhum download da SEFAZ-GO
                    funciona.
                  </p>
                </div>
              </div>
            </div>
          )}

          <Section
            title="Erros por causa"
            description="Agrupados pelo motivo e por de quem é a responsabilidade."
          >
            {(dados?.erros ?? []).length === 0 ? (
              <EmptyState title="Nenhum erro no período" description="Nada falhou por aqui." />
            ) : (
              <DataTable
                data={dados?.erros ?? []}
                columns={colunasErro}
                rowKey={(l) => l.codigo}
                pageSize={15}
                density="comfortable"
              />
            )}
          </Section>

          <Section
            title="Terminaram vazios"
            description="Downloads que deram &ldquo;concluído&rdquo; e trouxeram zero notas. Não são erros — são perguntas: esse cliente não emitiu mesmo nada no período?"
          >
            {(dados?.vazios ?? []).length === 0 ? (
              <EmptyState
                title="Nenhum vazio suspeito"
                description="Todo download que concluiu trouxe nota."
              />
            ) : (
              <DataTable
                data={dados?.vazios ?? []}
                columns={colunasVazio}
                rowKey={(l) => l.id}
                pageSize={15}
                density="comfortable"
              />
            )}
          </Section>
        </div>
      )}
    </>
  )
}
