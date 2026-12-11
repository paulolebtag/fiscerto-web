'use client'

/**
 * E13 — onde ganhamos e onde perdemos dinheiro.
 *
 * O "Painel do negócio" (P6.5) responde como está o negócio NO AGREGADO. Este responde outra
 * pergunta: quanto a IA nos custa, por cliente, e o que derruba esse custo.
 *
 * A economia que esta tela mostra, em uma frase: **custo real só existe quando a auditoria não
 * confia no classificador por tokens e cai no Grok.** Item resolvido pelo algoritmo custa R$ 0.
 * Por isso a taxa de fallback é o número mais importante daqui — e por isso a base aprendida
 * aparece como ativo: cada item resolvido por ela é uma chamada de Grok que não aconteceu.
 *
 * ⚠️ "Reuso" aqui é `item_ncm_source = 'learned'`, NÃO `learned_hits`. O `learned_hits` sobe no
 * ON CONFLICT de `salvar_ncm_aprendido`, ou seja, quando o Grok foi chamado OUTRA VEZ para um
 * nome que a base já conhecia — é contador de desperdício, não de economia. Chamá-lo de reuso
 * (como esta tela chegou a fazer) afirma exatamente o contrário do que o número diz.
 *
 * ⚠️ Duas moedas convivem de propósito. Pagamos em DÓLAR e recebemos em REAL; toda vez que a tela
 * mostra custo puro, ela mostra os dois. A conversão inteira acontece no BACKEND, com a cotação
 * manual de `billing_usd_brl_rate` — a tela não converte nada, só exibe, e diz qual cotação foi
 * usada. Se ela convertesse por conta própria, no dia em que a taxa mudasse haveria dois números
 * diferentes para a mesma pergunta.
 *
 * E a regra herdada do P6.5, que vale aqui inteira: número errado é pior que número ausente.
 * Ninguém confere painel — as pessoas acreditam nele. Valor ausente vira "—", nunca zero.
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { formatBRL } from '@/lib/masks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { DatePicker } from '@/components/ui/date-picker'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { KPI } from '@/components/ui/kpi'
import { Label } from '@/components/ui/label'
import { PageHeader } from '@/components/ui/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { Tooltip } from '@/components/ui/tooltip'

/* ------------------------------------------------------------------ contrato */

interface SerieMes {
  mes: string
  custo_usd: number
  custo_brl: number
  depositos: number
  tarifa: number
  auditorias: number
  aprendidos: number
  taxa_fallback: number
}

interface Cliente {
  tenant_id: number
  tenant_name: string
  comprado: number
  cortesia: number
  consumido: number
  tarifa: number
  produtos_cobrados: number
  custo_usd: number
  custo_brl: number
  margem: number
  auditorias: number
  auditorias_com_ia: number
  pct_ia: number
  saldo: number
}

interface Aprendido {
  learned_id: string
  nome: string
  ncm: string
  ncm_descricao: string | null
  origem: string
  confianca?: number | null
  hits: number
  criado_em: string
  custo_usd?: number | null
  custo_brl?: number | null
  chamadas?: number
}

interface Painel {
  ok: boolean
  motivo?: string
  incluindo_teste: boolean
  periodo: { de: string; ate: string }
  contas_de_teste: number
  cotacao: number
  custo: {
    usd_periodo: number; brl_periodo: number
    usd_total: number; brl_total: number
    chamadas: number
    medio_auditoria_usd: number | null; medio_auditoria_brl: number | null
    medio_item_usd: number | null; medio_item_brl: number | null
    /** custo do período separado por motor de busca (Grok x Gemini) */
    por_motor?: { motor: string; usd: number; brl: number; chamadas: number; medio_usd: number | null }[]
    /** busca própria (v4) por fornecedor no período; null = sem v4 no período */
    v4?: {
      itens: number
      serper_usd: number; serper_brl: number; serper_consultas: number
      deepinfra_usd: number; deepinfra_brl: number
      jev_usd: number; jev_brl: number
      por_modelo: { modelo: string; usd: number; brl: number }[]
    } | null
  }
  /** quem pesquisa o NCM hoje (o master escolhe em Configurações > Sistema) */
  motor_busca?: string
  /** quanto custa APRENDER um produto novo pela busca (todas as contas: a base é da plataforma).
   *  `medio_*` null = nenhuma busca no período. */
  aprender?: {
    produtos: number
    usd_total: number
    medio_usd: number | null; medio_brl: number | null
    /** o mesmo, sem as buscas do Gemini (5.000/mês grátis no Google) */
    medio_franquia_usd: number | null; medio_franquia_brl: number | null
    produtos_cobrados: number
    por_cobrado_brl: number | null
    por_cobrado_franquia_brl: number | null
  }
  fallback: { itens: number; itens_ia: number; taxa: number }
  auditorias: { total: number; com_ia: number; custo_zero: number; pct_custo_zero: number }
  receita: {
    tarifa_periodo: number; tarifa_total: number
    comprado: number; cortesia: number; consumido: number; credito_parado: number
  }
  margem: { periodo: number }
  base: {
    produtos: number; aprendidos: number
    aprendidos_grok: number; aprendidos_manual: number
    aprendidos_periodo: number
    /** itens que a base resolveu sozinha — chamadas de Grok que NÃO aconteceram */
    reuso: number
    /** Grok chamado de novo para nome já conhecido — desperdício, não economia */
    reaprendizados: number
    economia_estimada_brl: number
  }
  serie: SerieMes[]
  clientes: Cliente[]
  aprendidos_recentes: Aprendido[]
}

interface RespostaAprendidos {
  ok: boolean
  cotacao: number
  total: number
  pagina: number
  limite: number
  aprendidos: Aprendido[]
}

/* ------------------------------------------------------------------ formatação */

/** Ausente vira travessão. Zero é uma afirmação; travessão é a ausência dela. */
const nomeMotor = (m?: string | null) =>
  m === 'gemini' ? 'Gemini 3.8 Flash' : m === 'v4' ? 'Busca própria (v4)' : 'Grok 4.3'
// nome curto do modelo do DeepInfra para a quebra da v4 (o id completo vem do serviço)
const nomeModeloV4 = (m: string) =>
  /gemma/i.test(m) ? 'Gemma' : /qwen/i.test(m) ? 'Qwen' : /glm/i.test(m) ? 'GLM' : m
const num = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v) ? '—' : v.toLocaleString('pt-BR')

const brl = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v) ? '—' : formatBRL(v)

/**
 * Dólar com 4 casas. O custo de UMA chamada do Grok é fração de centavo de dólar — arredondar
 * para 2 casas mostraria "US$ 0,00" para um custo que existe, e um zero falso é pior que um
 * número feio.
 */
const usd = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v)
    ? '—'
    : `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`

const pct = (v: number | null | undefined) =>
  v === null || v === undefined || Number.isNaN(v) ? '—' : `${v.toLocaleString('pt-BR')}%`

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

function dataHora(v: string | null | undefined) {
  if (!v) return '—'
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pt-BR')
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

/* ------------------------------------------------------------------ gráfico */

/**
 * Barras em CSS puro — o projeto não tem biblioteca de gráfico, e trazer uma para cinco séries
 * seria peso novo no bundle por pouco. Escala pelo maior valor da própria série.
 *
 * É uma versão genérica (recebe os pares mês/valor prontos) da que o P6.5 tem local. Optei por
 * não extrair a do P6.5 para um componente compartilhado agora: aquele painel está no ar e
 * funcionando, e mexer nele para ganhar reuso seria arriscar uma tela boa por conveniência.
 */
function Barras({ dados, cor, formatar }: {
  dados: { mes: string; valor: number }[]
  cor: string
  formatar: (v: number) => string
}) {
  const max = Math.max(1, ...dados.map((d) => Number(d.valor) || 0))
  return (
    // `min-w-0` no pai + `overflow-x-auto`: sem os dois o gráfico empurra a largura da página
    // inteira e a janela ganha barra de rolagem horizontal.
    <div className="min-w-0 overflow-x-auto pb-1">
      <div className="flex min-w-[280px] items-end gap-1.5" style={{ height: 132 }}>
        {dados.map((d) => {
          const v = Number(d.valor) || 0
          return (
            <Tooltip
              key={d.mes}
              content={<span className="hf-tabular">{mesCompleto(d.mes)}: {formatar(v)}</span>}
            >
              <div className="flex min-w-[22px] flex-1 cursor-default flex-col items-center gap-1">
                <span className="hf-tabular text-[10px] text-[var(--text-tertiary)]">
                  {v > 0 ? formatar(v) : ''}
                </span>
                <div
                  className="w-full rounded-t-[var(--radius-sm)] transition-opacity hover:opacity-80"
                  // altura mínima de 2px: mês com zero precisa aparecer como barra rente ao
                  // chão, não sumir — sumir faria o gráfico mentir sobre a tendência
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

/** Par US$/R$ para quando a tela mostra CUSTO puro — nunca uma moeda sozinha. */
function Duplo({ usdV, brlV }: { usdV: number | null; brlV: number | null }) {
  return (
    <span className="hf-tabular">
      {brl(brlV)}
      <span className="ml-1.5 text-[11px] font-normal text-[var(--text-tertiary)]">
        {usd(usdV)}
      </span>
    </span>
  )
}

/* ------------------------------------------------------------------ página */

export default function MasterCustoLucroPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedTenant } = useTenant()

  const [data, setData] = useState<Painel | null>(null)
  const [loading, setLoading] = useState(true)
  const [incluirTeste, setIncluirTeste] = useState(false)
  const [de, setDe] = useState<Date | null>(mesesAtras(11))
  const [ate, setAte] = useState<Date | null>(new Date())

  // Drilldown dos aprendidos: só busca quando o master pede. É a consulta mais cara da tela
  // (cruza ai_costs com os itens), e ninguém deve pagar por ela ao abrir a página.
  const [drill, setDrill] = useState<RespostaAprendidos | null>(null)
  const [drillAberto, setDrillAberto] = useState(false)
  const [drillLoading, setDrillLoading] = useState(false)
  const [busca, setBusca] = useState('')
  const [pagina, setPagina] = useState(1)

  // Derivado, nunca guardado: um `presetAtivo` em estado próprio ficaria dizendo "12m" depois de
  // o usuário mexer nas datas — o botão aceso mentindo sobre o que está na tela.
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
    // Só busca para quem pode ver. O portão de VERDADE é o `if-master` do flow, que corta com
    // 403 antes de qualquer leitura; isto aqui é só não gastar uma chamada que voltaria negada.
    if (!selectedTenant || !ehMaster) return
    api
      .post<Painel>('/master/cost-profit', {
        tenant_id: selectedTenant.tenant_id,
        incluir_teste: incluirTeste,
        de: iso(de),
        ate: iso(ate),
      })
      .then(setData)
      .catch(() => toast.error('Não foi possível carregar o painel'))
      .finally(() => setLoading(false))
  }, [selectedTenant, ehMaster, incluirTeste, de, ate])

  const carregarDrill = useCallback((pag: number, termo: string) => {
    if (!selectedTenant || !ehMaster) return
    setDrillLoading(true)
    api
      .post<RespostaAprendidos>('/master/cost-profit', {
        tenant_id: selectedTenant.tenant_id,
        modo: 'aprendidos',
        busca: termo,
        pagina: pag,
        limite: 50,
      })
      .then(setDrill)
      .catch(() => toast.error('Não foi possível carregar os aprendidos'))
      .finally(() => setDrillLoading(false))
  }, [selectedTenant, ehMaster])

  // Redirect e carga em efeitos separados: misturados, o lint acusa setState dentro de efeito
  // com desvio — e a regra tem razão, são duas responsabilidades diferentes.
  useEffect(() => {
    if (user && !ehMaster) router.push('/dashboard')
  }, [user, ehMaster, router])

  useEffect(carregar, [carregar])

  if (loading) {
    return (
      <>
        <PageHeader title="Custo e lucro" description="Onde ganhamos e onde perdemos dinheiro." />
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
        <PageHeader title="Custo e lucro" />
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
  const serie = (campo: keyof Omit<SerieMes, 'mes'>) =>
    s.map((m) => ({ mes: m.mes, valor: Number(m[campo]) || 0 }))

  const colunas: DataTableColumn<Cliente>[] = [
    {
      key: 'tenant',
      header: 'Cliente',
      sticky: 'left',
      cell: (c) => <span className="font-medium">{c.tenant_name}</span>,
      sortValue: (c) => c.tenant_name,
    },
    {
      key: 'tarifa',
      header: 'Receita de auditoria',
      align: 'right',
      cell: (c) => (
        <Tooltip content={`${num(c.produtos_cobrados)} produto(s) cobrado(s) no período`}>
          <span className="hf-tabular">{brl(c.tarifa)}</span>
        </Tooltip>
      ),
      sortValue: (c) => c.tarifa,
    },
    {
      key: 'custo',
      header: 'Custo real',
      align: 'right',
      cell: (c) => <Duplo usdV={c.custo_usd} brlV={c.custo_brl} />,
      sortValue: (c) => c.custo_brl,
    },
    {
      key: 'margem',
      header: 'Margem',
      align: 'right',
      // A cor diz o sinal antes de a pessoa ler o número. Zero é neutro de propósito: não é
      // vitória nem problema, é cliente que ainda não movimentou.
      cell: (c) => (
        <Badge variant={c.margem > 0 ? 'success' : c.margem < 0 ? 'danger' : 'neutral'}>
          <span className="hf-tabular">{brl(c.margem)}</span>
        </Badge>
      ),
      sortValue: (c) => c.margem,
    },
    {
      key: 'auditorias',
      header: 'Auditorias',
      align: 'right',
      cell: (c) => (
        <span className="hf-tabular">
          {num(c.auditorias)}
          {c.auditorias_com_ia > 0 ? (
            <span className="ml-1 text-[11px] text-[var(--text-tertiary)]">
              ({num(c.auditorias_com_ia)} com IA)
            </span>
          ) : null}
        </span>
      ),
      sortValue: (c) => c.auditorias,
    },
    {
      key: 'pct_ia',
      header: '% itens na IA',
      align: 'right',
      cell: (c) => <span className="hf-tabular">{pct(c.pct_ia)}</span>,
      sortValue: (c) => c.pct_ia,
    },
    {
      key: 'comprado',
      header: 'Depositado',
      align: 'right',
      cell: (c) => <span className="hf-tabular">{brl(c.comprado)}</span>,
      sortValue: (c) => c.comprado,
    },
    {
      key: 'cortesia',
      header: 'Cortesia',
      align: 'right',
      // Fica visível, mas nunca entrou na margem: é crédito que não virou receita.
      cell: (c) =>
        c.cortesia > 0
          ? <Badge variant="warning"><span className="hf-tabular">{brl(c.cortesia)}</span></Badge>
          : <span className="text-[var(--text-tertiary)]">—</span>,
      sortValue: (c) => c.cortesia,
    },
    {
      key: 'consumido',
      header: 'Consumido',
      align: 'right',
      cell: (c) => <span className="hf-tabular">{brl(c.consumido)}</span>,
      sortValue: (c) => c.consumido,
    },
    {
      key: 'saldo',
      header: 'Saldo',
      align: 'right',
      cell: (c) => <span className="hf-tabular">{brl(c.saldo)}</span>,
      sortValue: (c) => c.saldo,
    },
  ]

  const colunasAprendidos: DataTableColumn<Aprendido>[] = [
    {
      key: 'nome',
      header: 'Produto',
      sticky: 'left',
      cell: (a) => <span className="font-medium">{a.nome}</span>,
      sortValue: (a) => a.nome,
    },
    {
      key: 'ncm',
      header: 'NCM',
      cell: (a) => (
        <Tooltip content={a.ncm_descricao || 'sem descrição na nomenclatura'}>
          <span className="hf-mono">{a.ncm}</span>
        </Tooltip>
      ),
      sortValue: (a) => a.ncm,
    },
    {
      key: 'origem',
      header: 'Origem',
      // 'grok' (antigo) e 'gemini' (Fase 9) são os dois "pela IA"; só 'manual' é humano
      cell: (a) => (
        <Badge variant={a.origem === 'manual' ? 'neutral' : 'info'}>
          {a.origem === 'manual' ? 'manual' : a.origem === 'gemini' ? 'IA · Gemini' : 'IA · Grok'}
        </Badge>
      ),
      sortValue: (a) => a.origem,
    },
    {
      key: 'custo',
      header: 'Custo do aprendizado',
      align: 'right',
      // `null` aqui significa "não encontramos a chamada que ensinou" (aprendizado manual, ou
      // anterior ao registro do custo). Vira "—", nunca R$ 0,00 — que afirmaria que foi grátis.
      cell: (a) => <Duplo usdV={a.custo_usd ?? null} brlV={a.custo_brl ?? null} />,
      sortValue: (a) => a.custo_brl ?? -1,
    },
    {
      key: 'hits',
      header: 'Reaprendido',
      align: 'right',
      // NÃO é "reuso". `learned_hits` sobe quando a IA foi chamada OUTRA VEZ para um nome que a
      // base já tinha — é contador de desperdício. Rotular de reuso diria o oposto da verdade.
      cell: (a) => (
        <Tooltip content="Vezes que a IA foi chamada de novo para este produto, apesar de a base já conhecê-lo">
          <span className="hf-tabular">{num(a.hits)}</span>
        </Tooltip>
      ),
      sortValue: (a) => a.hits,
    },
    {
      key: 'criado',
      header: 'Aprendido em',
      align: 'right',
      cell: (a) => <span className="hf-tabular">{dataHora(a.criado_em)}</span>,
      sortValue: (a) => a.criado_em,
    },
  ]

  const totalPaginas = drill ? Math.max(1, Math.ceil(drill.total / (drill.limite || 50))) : 1

  return (
    <>
      <PageHeader
        title="Custo e lucro"
        description={
          <>
            {data.incluindo_teste
              ? 'Por cliente, INCLUINDO contas de teste. O tenant master fica sempre de fora.'
              : 'Por cliente. Contas de teste e o tenant master ficam de fora.'}
            <span className="block text-[12px] text-[var(--text-tertiary)]">
              Período: {ptBR(data.periodo?.de)} a {ptBR(data.periodo?.ate)}
              {' · '}
              {/* A cotação usada fica à vista. Um custo convertido sem dizer por quanto é um
                  número que não dá para conferir. */}
              <Tooltip content="Definida manualmente em Configurações globais → Sistema">
                <span>custo convertido a US$ 1 = {formatBRL(data.cotacao)}</span>
              </Tooltip>
            </span>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-3">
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
                ...(presetAtivo === 'custom' ? [{ value: 'custom', label: 'Período' } as const] : []),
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
                <Switch id="incluir-teste" checked={incluirTeste} onCheckedChange={setIncluirTeste} />
                <Label htmlFor="incluir-teste" className="cursor-pointer text-[12.5px]">
                  Incluir contas de teste
                </Label>
              </div>
            ) : null}
          </div>
        }
      />

      {/* ---------------------------------------------------------- A. nossos custos */}
      <div className="hf-grid-4 mb-4">
        <KPI
          label="Custo real no período"
          value={<Duplo usdV={data.custo.usd_periodo} brlV={data.custo.brl_periodo} />}
          subtle={`${num(data.custo.chamadas)} chamada(s) de IA · ${brl(data.custo.brl_total)} desde o início`}
          icon={<Icon name="cpu" size={11} />}
        />
        <KPI
          label="Custo médio por auditoria"
          value={<Duplo usdV={data.custo.medio_auditoria_usd} brlV={data.custo.medio_auditoria_brl} />}
          subtle={`sobre ${num(data.auditorias.total)} auditoria(s) do período`}
          icon={<Icon name="fileText" size={11} />}
        />
        <KPI
          label="Custo médio por item na IA"
          value={<Duplo usdV={data.custo.medio_item_usd} brlV={data.custo.medio_item_brl} />}
          subtle={`${num(data.fallback.itens_ia)} item(ns) caíram na IA`}
          icon={<Icon name="package" size={11} />}
        />
        <KPI
          label="Taxa de fallback para IA"
          value={pct(data.fallback.taxa)}
          // O número que dirige a redução de custo — dito com todas as letras, porque é o
          // único KPI daqui sobre o qual dá para AGIR.
          subtle={`${num(data.fallback.itens_ia)} de ${num(data.fallback.itens)} itens · quanto menor, menor o custo`}
          icon={<Icon name="trendUp" size={11} />}
          deltaDirection={data.fallback.taxa > 20 ? 'up' : 'down'}
        />
      </div>

      {/* Quem pesquisa hoje e quanto cada motor custou no período. Os dois alimentam os KPIs acima;
          aqui só aparecem separados, para comparar. */}
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          Quem pesquisa o NCM hoje:
          <Badge variant="info">{nomeMotor(data.motor_busca)}</Badge>
        </span>
        {(data.custo.por_motor ?? []).length === 0 ? (
          <span className="text-[var(--text-tertiary)]">nenhuma chamada de IA no período</span>
        ) : (
          (data.custo.por_motor ?? []).map((m) => (
            <span key={m.motor} className="hf-tabular">
              · {nomeMotor(m.motor)}: {brl(m.brl)} em {num(m.chamadas)} chamada(s)
              {m.medio_usd !== null ? ` · média US$ ${m.medio_usd.toFixed(3)}` : ''}
            </span>
          ))
        )}
      </div>

      {/* V4: de onde vem o custo da busca própria. Soma no custo acima; aqui só se abre por fornecedor. */}
      {data.custo.v4 ? (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            Busca própria (v4) por fornecedor:
            <Badge variant="neutral">{num(data.custo.v4.itens)} item(ns)</Badge>
          </span>
          <span className="hf-tabular">
            · Google (Serper): {brl(data.custo.v4.serper_brl)} em {num(data.custo.v4.serper_consultas)} consulta(s)
          </span>
          <span className="hf-tabular">
            · LLMs (DeepInfra): {brl(data.custo.v4.deepinfra_brl)}
            {data.custo.v4.por_modelo.length > 0
              ? ` (${data.custo.v4.por_modelo.map((x) => `${nomeModeloV4(x.modelo)} ${brl(x.brl)}`).join(', ')})`
              : ''}
          </span>
          <span className="hf-tabular">· Jev: {brl(data.custo.v4.jev_brl)}</span>
        </div>
      ) : null}

      {/* Quanto custa aprender 1 produto novo — o número para calibrar a tarifa por produto.
          Valor cheio = depois da franquia do Google (é assim que o custo é gravado). */}
      {data.aprender ? (
        <div className="hf-grid-2 mb-4">
          <KPI
            label="Custo médio para aprender 1 produto novo"
            value={<Duplo usdV={data.aprender.medio_usd} brlV={data.aprender.medio_brl} />}
            subtle={`${num(data.aprender.produtos)} produto(s) aprendido(s) pela busca · ${brl(data.aprender.medio_franquia_brl)} dentro da franquia · todas as contas, inclusive a master`}
            icon={<Icon name="package" size={11} />}
          />
          <KPI
            label="Custo de IA por produto cobrado"
            value={brl(data.aprender.por_cobrado_brl)}
            subtle={`${num(data.aprender.produtos_cobrados)} produto(s) novo(s) cobrado(s) de clientes · ${brl(data.aprender.por_cobrado_franquia_brl)} dentro da franquia`}
            icon={<Icon name="dollar" size={11} />}
          />
        </div>
      ) : null}

      {/* ---------------------------------------------------------- B. economia unitária */}
      <div className="hf-grid-4 mb-4">
        <KPI
          label="Receita de auditoria"
          value={brl(data.receita.tarifa_periodo)}
          subtle={`tarifa por produto · ${brl(data.receita.tarifa_total)} desde o início`}
          icon={<Icon name="dollar" size={11} />}
        />
        <KPI
          label="Margem no período"
          value={
            <Badge variant={data.margem.periodo > 0 ? 'success' : data.margem.periodo < 0 ? 'danger' : 'neutral'}>
              <span className="hf-tabular text-[15px]">{brl(data.margem.periodo)}</span>
            </Badge>
          }
          subtle="receita de auditoria − custo real convertido"
          icon={<Icon name="trendUp" size={11} />}
        />
        <KPI
          label="Auditorias sem custo"
          value={num(data.auditorias.custo_zero)}
          subtle={`${pct(data.auditorias.pct_custo_zero)} do total · resolvidas 100% pelo algoritmo`}
          icon={<Icon name="check" size={11} />}
        />
        <KPI
          label="Auditorias com IA"
          value={num(data.auditorias.com_ia)}
          subtle={`de ${num(data.auditorias.total)} no período`}
          icon={<Icon name="alertTriangle" size={11} />}
        />
      </div>

      {/* ---------------------------------------------------------- C. entradas e saldo */}
      <div className="hf-grid-4 mb-4">
        <KPI
          label="Depositado no período"
          value={brl(data.receita.comprado)}
          subtle="compras no Mercado Pago"
          icon={<Icon name="creditCard" size={11} />}
        />
        <KPI
          label="Cortesia concedida"
          value={brl(data.receita.cortesia)}
          // Dito em voz alta: cortesia é despesa nossa, não receita. Deixar isso implícito foi
          // exatamente o que fez o outro painel contar crédito de brinde como faturamento.
          subtle="crédito de brinde — não entra na margem"
          icon={<Icon name="star" size={11} />}
        />
        <KPI
          label="Consumido no período"
          value={brl(data.receita.consumido)}
          subtle="tudo que saiu do saldo dos clientes"
          icon={<Icon name="package" size={11} />}
        />
        <KPI
          label="Crédito parado"
          value={brl(data.receita.credito_parado)}
          subtle="já recebido, ainda vira serviço"
          icon={<Icon name="layers" size={11} />}
        />
      </div>

      {/* ---------------------------------------------------------- E. base de conhecimento */}
      <Card className="mb-4">
        <CardHeader>
          <CardTitle>Base de conhecimento</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="hf-grid-4 mb-3">
            <KPI label="Produtos na base" value={num(data.base.produtos)}
                 icon={<Icon name="database" size={11} />} />
            <KPI
              label="Aprendidos pela IA"
              value={num(data.base.aprendidos)}
              subtle={`${num(data.base.aprendidos_grok)} pela IA · ${num(data.base.aprendidos_manual)} manuais`}
              icon={<Icon name="cpu" size={11} />}
            />
            <KPI label="Aprendidos no período" value={num(data.base.aprendidos_periodo)}
                 subtle="quanto a base cresceu" icon={<Icon name="trendUp" size={11} />} />
            <KPI
              label="Economia estimada"
              value={brl(data.base.economia_estimada_brl)}
              // "Estimada" com todas as letras: é reuso × custo MÉDIO de uma chamada, não uma
              // medição. Chamar de "economia" seco venderia precisão que este número não tem.
              subtle={`${num(data.base.reuso)} item(ns) resolvido(s) pela base × custo médio de uma chamada`}
              icon={<Icon name="check" size={11} />}
            />
          </div>

          {data.base.reaprendizados > 0 ? (
            <div className="mb-3 rounded-[var(--radius-md)] border border-[color-mix(in_oklab,var(--warning-600)_25%,transparent)] bg-[var(--surface-warning)] px-3 py-2 text-[12.5px] text-[var(--on-warning)]">
              <strong className="hf-tabular">{num(data.base.reaprendizados)}</strong> reaprendizado(s):
              a IA foi chamada de novo para um produto que a base <em>já</em> conhecia. Isso é custo
              que não precisava existir — vale investigar por que o reuso não pegou.
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
            <p className="text-[12.5px] text-[var(--text-secondary)]">
              Cada produto aprendido é uma chamada de IA que não se repete. Abra a lista para ver
              o que a base aprendeu, quando, e quanto custou cada aprendizado.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const abrir = !drillAberto
                setDrillAberto(abrir)
                if (abrir && !drill) carregarDrill(1, '')
              }}
            >
              {drillAberto ? 'Ocultar lista' : 'Ver aprendidos'}
            </Button>
          </div>

          {drillAberto ? (
            <div className="mt-4">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Input
                  type="text"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { setPagina(1); carregarDrill(1, busca) }
                  }}
                  placeholder="Buscar por produto ou NCM…"
                  className="max-w-[280px]"
                />
                <Button variant="outline" size="sm" disabled={drillLoading}
                        onClick={() => { setPagina(1); carregarDrill(1, busca) }}>
                  Buscar
                </Button>
                {drill ? (
                  <span className="text-[12px] text-[var(--text-tertiary)]">
                    {num(drill.total)} aprendido(s)
                  </span>
                ) : null}
              </div>

              <DataTable
                data={drill?.aprendidos ?? []}
                columns={colunasAprendidos}
                rowKey={(a) => a.learned_id}
                density="compact"
                loading={drillLoading}
                empty={<span className="text-[13px] text-[var(--text-tertiary)]">
                  Nenhum produto aprendido encontrado.
                </span>}
              />

              {totalPaginas > 1 ? (
                <div className="mt-3 flex items-center justify-end gap-2">
                  <Button variant="outline" size="sm" disabled={drillLoading || pagina <= 1}
                          onClick={() => { const p = pagina - 1; setPagina(p); carregarDrill(p, busca) }}>
                    Anterior
                  </Button>
                  <span className="hf-tabular text-[12px] text-[var(--text-tertiary)]">
                    {pagina} de {totalPaginas}
                  </span>
                  <Button variant="outline" size="sm" disabled={drillLoading || pagina >= totalPaginas}
                          onClick={() => { const p = pagina + 1; setPagina(p); carregarDrill(p, busca) }}>
                    Próxima
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* ---------------------------------------------------------- D. séries mensais */}
      <div className="hf-grid-3 mb-4">
        <Card className="min-w-0">
          <CardHeader><CardTitle>Custo real por mês (R$)</CardTitle></CardHeader>
          <CardContent>
            <Barras dados={serie('custo_brl')} cor="var(--danger-500)"
                    formatar={(v) => formatBRL(v).replace('R$', '').trim()} />
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader><CardTitle>Taxa de fallback por mês (%)</CardTitle></CardHeader>
          <CardContent>
            <Barras dados={serie('taxa_fallback')} cor="var(--warning-500)"
                    formatar={(v) => `${v}%`} />
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader><CardTitle>Receita de auditoria por mês</CardTitle></CardHeader>
          <CardContent>
            <Barras dados={serie('tarifa')} cor="var(--success-500)"
                    formatar={(v) => formatBRL(v).replace('R$', '').trim()} />
          </CardContent>
        </Card>
      </div>

      <div className="hf-grid-3 mb-4">
        <Card className="min-w-0">
          <CardHeader><CardTitle>Depósitos por mês</CardTitle></CardHeader>
          <CardContent>
            <Barras dados={serie('depositos')} cor="var(--primary-500)"
                    formatar={(v) => formatBRL(v).replace('R$', '').trim()} />
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader><CardTitle>Auditorias por mês</CardTitle></CardHeader>
          <CardContent>
            <Barras dados={serie('auditorias')} cor="var(--info-500)" formatar={(v) => String(v)} />
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader><CardTitle>Produtos aprendidos por mês</CardTitle></CardHeader>
          <CardContent>
            <Barras dados={serie('aprendidos')} cor="var(--primary-400)" formatar={(v) => String(v)} />
          </CardContent>
        </Card>
      </div>

      {/* ---------------------------------------------------------- F. por cliente */}
      <Card>
        <CardHeader>
          <CardTitle>Por cliente</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            data={data.clientes ?? []}
            columns={colunas}
            rowKey={(c) => c.tenant_id}
            density="compact"
            pageSize={25}
            empty={<span className="text-[13px] text-[var(--text-tertiary)]">
              Nenhum cliente no período selecionado.
            </span>}
          />
        </CardContent>
      </Card>
    </>
  )
}
