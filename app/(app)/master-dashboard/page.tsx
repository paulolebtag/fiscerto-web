'use client'

/**
 * P6.5 — o painel que responde "como está o negócio".
 *
 * Até aqui o master tinha telas de CONFIGURAÇÃO (usuários, settings, NCM) e o dashboard do
 * tenant — que mostra a operação de UM cliente. Para saber quantos clientes existem ou quanto
 * entrou no mês, a resposta era abrir o DBeaver.
 *
 * ⚠️ Todo número vem do backend já filtrado: conta de teste e o próprio tenant master ficam de
 * fora. A tela NÃO recalcula nada — se ela somasse por conta própria, no dia em que a regra
 * mudasse no flow o painel continuaria mostrando o número antigo.
 *
 * E a regra que vale para a tela inteira: número errado é pior que número ausente. Ninguém
 * confere painel; as pessoas acreditam nele. Por isso valor ausente vira "—", nunca zero.
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { formatBRL } from '@/lib/masks'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { DatePicker } from '@/components/ui/date-picker'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { Tooltip } from '@/components/ui/tooltip'
import { Icon } from '@/components/ui/icon'
import { KPI } from '@/components/ui/kpi'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'

interface Serie {
  mes: string
  clientes_novos: number
  receita: number
  auditorias: number
}

interface Painel {
  ok: boolean
  motivo?: string
  // Ecoado pelo backend: a tela mostra o que ELE aplicou, nao o proprio estado.
  incluindo_teste: boolean
  /** o período que o backend REALMENTE aplicou (invertido vira endireitado) */
  periodo: { de: string; ate: string }
  contas_de_teste: number
  contas: { total: number; ativos: number; bloqueados: number; novos_no_periodo: number }
  receita: { total: number; no_periodo: number }
  estornos: { devolvido: number; esperando: number; congelado: number }
  credito_nao_usado: number
  custo_ia: { total: number; no_periodo: number }
  uso: { empresas: number; auditorias: number; auditorias_no_periodo: number; downloads: number }
  serie: Serie[]
}

/** Ausente vira travessão. Zero é uma afirmação; travessão é a ausência dela. */
const num = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v) ? '—' : v.toLocaleString('pt-BR')
const brl = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v) ? '—' : formatBRL(v)

function mesesAtras(n: number): Date {
  const d = new Date()
  d.setMonth(d.getMonth() - n)
  d.setDate(1)
  return d
}

/** `YYYY-MM-DD` no fuso LOCAL. `toISOString()` daria o dia anterior à noite no Brasil (UTC-3). */
function iso(d: Date | null): string {
  if (!d) return ''
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

/** `YYYY-MM-DD` do backend em `dd/mm/aaaa`, sem passar por Date (que reinterpretaria o fuso). */
function ptBR(d: string) {
  const [a, m, dia] = (d || '').split('-')
  return dia ? `${dia}/${m}/${a}` : '—'
}

function mesCompleto(mes: string) {
  const [a, m] = mes.split('-')
  return new Date(Number(a), Number(m) - 1, 1)
    .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

function mesLegivel(mes: string) {
  const [a, m] = mes.split('-')
  return new Date(Number(a), Number(m) - 1, 1).toLocaleDateString('pt-BR', { month: 'short' })
}

/**
 * Barras em CSS puro — o projeto não tem biblioteca de gráfico, e trazer uma para três séries
 * seria peso novo no bundle por pouco. Escala pelo maior valor da própria série.
 */
function Barras({ dados, campo, cor, formatar }: {
  dados: Serie[]
  campo: keyof Omit<Serie, 'mes'>
  cor: string
  formatar: (v: number) => string
}) {
  const max = Math.max(1, ...dados.map((d) => Number(d[campo]) || 0))
  return (
    // `min-w-0` no pai + `overflow-x-auto`: sem os dois o gráfico empurra a largura da página
    // inteira (12 barras × largura mínima) e a janela ganha barra de rolagem horizontal.
    <div className="min-w-0 overflow-x-auto pb-1">
      <div className="flex min-w-[280px] items-end gap-1.5" style={{ height: 132 }}>
        {dados.map((d) => {
          const v = Number(d[campo]) || 0
          return (
            <Tooltip
              key={d.mes}
              content={
                <span className="hf-tabular">
                  {mesCompleto(d.mes)}: {formatar(v)}
                </span>
              }
            >
              <div className="flex min-w-[22px] flex-1 cursor-default flex-col items-center gap-1">
                <span className="hf-tabular text-[10px] text-[var(--text-tertiary)]">
                  {v > 0 ? formatar(v) : ''}
                </span>
                <div
                  className="w-full rounded-t-[var(--radius-sm)] transition-opacity hover:opacity-80"
                  // altura mínima de 2px: mês com zero precisa aparecer como barra rente ao chão,
                  // não sumir — sumir faria o gráfico mentir sobre a tendência
                  style={{ height: Math.max(2, (v / max) * 96), background: cor }}
                />
                <span className="text-[10px] text-[var(--text-tertiary)]">{mesLegivel(d.mes)}</span>
              </div>
            </Tooltip>
          )
        })}
      </div>
    </div>
  )
}

export default function MasterDashboardPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedTenant } = useTenant()
  const [data, setData] = useState<Painel | null>(null)
  const [loading, setLoading] = useState(true)
  // O PADRAO e' nao mostrar conta de teste, e o padrao de verdade mora no SQL. Aqui ele so'
  // e' espelhado -- se os dois divergirem, quem manda e' o que gerou os numeros.
  const [incluirTeste, setIncluirTeste] = useState(false)
  // Um período manda em tudo: nos KPIs e no gráfico. Duas janelas na mesma tela fariam alguém
  // ler um número e concluir outra coisa.
  const [de, setDe] = useState<Date | null>(mesesAtras(11))
  const [ate, setAte] = useState<Date | null>(new Date())

  // Derivado, nunca guardado: um `presetAtivo` em estado próprio ficaria dizendo "12m" depois
  // de o usuário mexer nas datas — o botão aceso mentindo sobre o que está na tela.
  const presetAtivo = ((): '6' | '12' | '24' | 'custom' => {
    const hoje = new Date()
    if (!de || !ate || iso(ate) !== iso(hoje)) return 'custom'
    for (const n of [6, 12, 24] as const) {
      if (iso(de) === iso(mesesAtras(n - 1))) return String(n) as '6' | '12' | '24'
    }
    return 'custom'
  })()

  const ehMaster = !!user?.user_is_master_admin

  const carregar = useCallback(() => {
    // Só busca para quem pode ver. O portão de VERDADE está no flow (flag de master vindo do
    // token); isto aqui é só não gastar uma chamada que voltaria negada.
    if (!selectedTenant || !ehMaster) return
    // Sem `setLoading(true)` aqui de propósito: o estado já nasce `true` e este painel carrega
    // uma vez. Ligar de novo dentro do efeito é setState síncrono em efeito — o lint acusa, e
    // com razão: causa render em cascata. Os números são globais, então trocar de tenant não
    // muda nada que justifique piscar a tela.
    api
      .post<Painel>('/master/dashboard', {
        tenant_id: selectedTenant.tenant_id,
        incluir_teste: incluirTeste,
        de: iso(de),
        ate: iso(ate),
      })
      .then(setData)
      .catch(() => toast.error('Não foi possível carregar o painel'))
      .finally(() => setLoading(false))
  }, [selectedTenant, ehMaster, incluirTeste, de, ate])

  // Redirect e carga em efeitos separados: misturados, o lint acusa setState dentro de efeito
  // com desvio — e a regra tem razão, sao duas responsabilidades diferentes.
  useEffect(() => {
    if (user && !ehMaster) router.push('/dashboard')
  }, [user, ehMaster, router])

  useEffect(carregar, [carregar])

  if (loading) {
    return (
      <>
        <PageHeader title="Painel do negócio" description="Números de toda a plataforma." />
        <div className="hf-grid-4 mb-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full" />)}
        </div>
        <Skeleton className="h-48 w-full" />
      </>
    )
  }

  if (!data?.ok) {
    return (
      <>
        <PageHeader title="Painel do negócio" />
        <Card>
          <CardContent className="py-4 text-[13px] text-[var(--text-tertiary)]">
            {data?.motivo === 'nao_autorizado'
              ? 'Este painel é do admin master.'
              : 'Painel indisponível no momento.'}
          </CardContent>
        </Card>
      </>
    )
  }

  const s = data.serie ?? []

  return (
    <>
      <PageHeader
        title="Painel do negócio"
        description={
          <>
            {data.incluindo_teste
              ? 'Números de toda a plataforma, INCLUINDO contas de teste. O tenant master fica sempre de fora.'
              : 'Números de toda a plataforma. Contas de teste e o tenant master ficam de fora.'}
            {/* O período mostrado é o que o BACKEND aplicou — datas invertidas voltam
                endireitadas, e inválidas voltam no padrão. Ecoar o estado da tela esconderia
                essa correção e o master leria o gráfico achando que pediu outra coisa. */}
            {data.periodo?.de ? (
              <span className="block text-[12px] text-[var(--text-tertiary)]">
                Período: {ptBR(data.periodo.de)} a {ptBR(data.periodo.ate)}
              </span>
            ) : null}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {/* Presets: o caso comum resolvido em um clique. O date picker fica ao lado para
                quando a pergunta for específica. */}
            <ToggleGroup
              ariaLabel="Período"
              value={presetAtivo}
              onValueChange={(v) => {
                if (v === 'custom') return
                setDe(mesesAtras(Number(v) - 1))
                setAte(new Date())
              }}
              options={[
                { value: '6', label: '6m' },
                { value: '12', label: '12m' },
                { value: '24', label: '24m' },
                ...(presetAtivo === 'custom'
                  ? [{ value: 'custom', label: 'Período' } as const]
                  : []),
              ]}
            />
            <div className="flex items-center gap-1.5">
              <DatePicker value={de} onChange={setDe} placeholder="De" className="w-[130px]" />
              <span className="text-[var(--text-tertiary)]">–</span>
              <DatePicker value={ate} onChange={setAte} placeholder="Até" className="w-[130px]" />
            </div>
            {/* O toggle só existe se houver conta de teste: oferecer um filtro que não muda nada
                é ruído, e o master ficaria se perguntando se está funcionando. */}
            {data.contas_de_teste > 0 ? (
              <div className="flex items-center gap-2">
                <Switch
                  id="incluir-teste"
                  checked={incluirTeste}
                  onCheckedChange={setIncluirTeste}
                />
                <Label htmlFor="incluir-teste" className="cursor-pointer text-[12.5px]">
                  Incluir contas de teste
                </Label>
              </div>
            ) : null}
          </div>
        }
      />

      <div className="hf-grid-4 mb-4">
        <KPI label="Clientes ativos" value={num(data.contas.ativos)}
             subtle={`${num(data.contas.total)} no total`} icon={<Icon name="users" size={11} />} />
        <KPI label="Novos no período" value={num(data.contas.novos_no_periodo)}
             icon={<Icon name="trendUp" size={11} />} />
        <KPI label="Receita no período" value={brl(data.receita.no_periodo)}
             subtle={`${brl(data.receita.total)} desde o início`} icon={<Icon name="dollar" size={11} />} />
        <KPI label="Auditorias no período" value={num(data.uso.auditorias_no_periodo)}
             subtle={`${num(data.uso.auditorias)} no total`} icon={<Icon name="fileText" size={11} />} />
      </div>

      <div className="hf-grid-4 mb-4">
        <KPI label="Empresas cadastradas" value={num(data.uso.empresas)}
             icon={<Icon name="building" size={11} />} />
        <KPI label="Crédito não usado" value={brl(data.credito_nao_usado)}
             subtle="já recebido, ainda vira serviço" icon={<Icon name="package" size={11} />} />
        <KPI label="Custo de IA no período" value={brl(data.custo_ia.no_periodo)}
             subtle={`${brl(data.custo_ia.total)} desde o início`} icon={<Icon name="cpu" size={11} />} />
        <KPI
          label="Estornos"
          value={brl(data.estornos.devolvido)}
          subtle={
            data.estornos.esperando > 0
              ? `${data.estornos.esperando} esperando decisão (${brl(data.estornos.congelado)} congelados)`
              : 'nenhum esperando decisão'
          }
          icon={<Icon name="refresh" size={11} />}
        />
      </div>

      {data.contas.bloqueados > 0 || data.contas_de_teste > 0 ? (
        <Card className="mb-4">
          <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-1 py-3 text-[12.5px] text-[var(--text-secondary)]">
            {data.contas.bloqueados > 0 ? (
              <span>
                <strong className="hf-tabular">{num(data.contas.bloqueados)}</strong> cliente(s) bloqueado(s)
              </span>
            ) : null}
            {/* Dito em voz alta de propósito: um número menor sem explicação faz o master
                procurar o erro no lugar errado. A palavra muda com o modo — chamar de
                "excluídas" com o filtro ligado seria um rótulo mentindo. */}
            {data.contas_de_teste > 0 ? (
              <span>
                <strong className="hf-tabular">{num(data.contas_de_teste)}</strong> conta(s) de teste{' '}
                {data.incluindo_teste ? 'INCLUÍDAS nos números' : 'fora dos números'}
              </span>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* `min-w-0` nas cartas: `repeat(3, 1fr)` não encolhe abaixo do conteúdo mínimo, e sem
          isso o gráfico empurrava a largura da página inteira. Era a causa do scroll. */}
      <div className="hf-grid-3">
        <Card className="min-w-0">
          <CardHeader><CardTitle>Receita por mês</CardTitle></CardHeader>
          <CardContent>
            <Barras dados={s} campo="receita" cor="var(--success-500)"
                    formatar={(v) => formatBRL(v).replace('R$', '').trim()} />
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader><CardTitle>Clientes novos por mês</CardTitle></CardHeader>
          <CardContent>
            <Barras dados={s} campo="clientes_novos" cor="var(--primary-500)"
                    formatar={(v) => String(v)} />
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader><CardTitle>Auditorias por mês</CardTitle></CardHeader>
          <CardContent>
            <Barras dados={s} campo="auditorias" cor="var(--info-500)" formatar={(v) => String(v)} />
          </CardContent>
        </Card>
      </div>
    </>
  )
}
