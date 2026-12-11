'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Icon } from '@/components/ui/icon'
import { Checkbox } from '@/components/ui/checkbox'
import { Spinner } from '@/components/ui/spinner'
import { Progress } from '@/components/ui/progress'
import { EmptyState } from '@/components/ui/empty-state'
import { Pagination } from '@/components/ui/pagination'
import { ToggleGroup } from '@/components/ui/toggle-group'
import { StatusConexao, type EstadoDaConexao } from '@/components/ui/status-conexao'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { CustomReportView } from '@/components/reports/CustomReportView'
import {
  ProdutoAuditoriaSheet,
  type AuditoriaDoProduto,
} from '@/components/companies/ProdutoAuditoriaSheet'

import { api } from '@/lib/api'
import type { Company } from '@/lib/types'

/**
 * (CAT-06) A aba **Produtos** da empresa — catálogo, cobertura e seleção numa tela só.
 *
 * Ela funde o que antes eram dois assuntos: "os produtos do cliente" e "o que foi auditado".
 * Produto nunca auditado aparece na mesma lista que o auditado, com a situação dizendo o que falta.
 *
 * De onde vem cada coisa, e por que importa:
 *  - a **lista** vem do computador do contador, ao vivo (a web não guarda catálogo);
 *  - o **"já auditado"** vem do banco, porque é dado PAGO e não pode depender de máquina ligada;
 *  - a **cobertura** precisa dos dois: o numerador é do banco, o denominador é do Desktop. Com o
 *    app desligado ela não aparece — dizer "0% auditado" quando na verdade não dá para contar
 *    seria mentir com número, que é a pior forma de mentir numa tela fiscal.
 */

type ProdutoDoCatalogo = {
  chave: string
  descricao: string
  incoerente: boolean
  ja_auditado: boolean
  ultima_auditoria: string | null
  /** O resultado, quando já auditado. Vem junto com a linha para o painel abrir sem piscar. */
  auditoria: AuditoriaDoProduto | null
}

type Cobertura = {
  no_cadastro: number
  auditados: number
  pendentes: number
  percentual: number
}

type Resposta = {
  produtos: ProdutoDoCatalogo[]
  total: number
  cobertura: Cobertura | null
  auditados_no_total: number
} & EstadoDaConexao

const TAMANHO_PADRAO = 50

/**
 * A porcentagem escrita sem se contradizer. Espelho do `PercentualHonesto` do Desktop — o mesmo
 * cliente aberto nos dois lugares não pode dizer coisas diferentes sobre quanto já foi feito.
 *
 * "0% auditado · 1 de 2.698 produtos" apareceu na tela em 29/09: a conta estava certa (0,04%
 * arredonda para zero), mas a frase diz duas coisas opostas, e quem lê acredita no "0%". O
 * arredondamento apagou justamente o produto que o contador tinha acabado de pagar.
 *
 * Vale nas duas pontas: 2.697 de 2.698 daria "100% auditado" com um produto ainda faltando.
 */
function percentualHonesto(parte: number, total: number): string {
  if (total <= 0 || parte <= 0) return '0%'
  if (parte >= total) return '100%'
  const pct = Math.round((parte * 100) / total)
  if (pct <= 0) return 'menos de 1%'
  if (pct >= 100) return 'quase 100%'
  return `${pct}%`
}

export function ProdutosTab({
  company,
  tenantId,
  isAdmin,
  situacaoInicial,
}: {
  company: Company
  tenantId: number
  isAdmin: boolean
  /**
   * Filtro com que a aba abre. Vem do link de "Minhas auditorias → ver produtos auditados": quem
   * clica ali quer ver o que JÁ foi auditado, e abrir no padrão ("faltam") mostraria justamente a
   * lista oposta à que ele pediu.
   */
  situacaoInicial?: 'pendentes' | 'auditados' | 'todos'
}) {
  const [produtos, setProdutos] = useState<ProdutoDoCatalogo[]>([])
  const [total, setTotal] = useState(0)
  /**
   * A cobertura é da EMPRESA, não do filtro: "61% auditado" não muda porque o contador clicou em
   * "Auditados". O ramo que lê só o que foi pago não fala com o Desktop e devolve `null` (ele não
   * tem o denominador) — segurar a última conhecida evita a barra piscar e sumir a cada clique.
   */
  const [cobertura, setCobertura] = useState<Cobertura | null>(null)
  const [auditadosNoTotal, setAuditadosNoTotal] = useState(0)
  const [conexao, setConexao] = useState<EstadoDaConexao>({ desktop_ok: true })

  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [buscaDebounced, setBuscaDebounced] = useState('')
  /**
   * O filtro de situação. Três valores, não dois booleanos: "a auditar" e "auditados" são
   * excludentes, e com dois booleanos existiria o estado impossível de marcar os dois.
   *
   * Até 29/09 o valor `auditados` era calculado no flow e MORRIA lá: não ia ao Desktop nem
   * filtrava na volta, então quem escolhia "Auditados" recebia a lista inteira sem ter como
   * perceber. Agora o Desktop filtra (é quem pagina, então o total fica honesto) e o flow
   * refiltra na volta, porque quem tem a última palavra sobre o que foi PAGO é o banco.
   */
  const [situacao, setSituacao] = useState<'pendentes' | 'auditados' | 'todos'>(situacaoInicial ?? 'pendentes')

  /**
   * Ordenação pela coluna Situação, em três estados: sem ordem (o padrão da tela, que é maior
   * faturamento primeiro), pendentes primeiro, auditados primeiro — e volta ao padrão.
   *
   * O terceiro estado existe porque ordenação sem volta é armadilha: quem clicou sem querer
   * ficaria sem caminho de retorno a não ser recarregando a página.
   */
  const [ordemSituacao, setOrdemSituacao] = useState<null | 'situacao' | 'situacao_desc'>(null)
  const [soDivergentes, setSoDivergentes] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(TAMANHO_PADRAO)
  const [refreshKey, setRefreshKey] = useState(0)

  // A seleção vive por CHAVE, não pela linha: ela precisa sobreviver à troca de página, senão o
  // contador marca 50, vira a página e descobre no fim que mandou auditar outra coisa.
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [enviando, setEnviando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [verRelatorio, setVerRelatorio] = useState(false)

  /**
   * (CAT-11) A seleção que veio do app do contador. Ele escolheu lá, clicou em "Enviar para
   * auditoria", e o app abriu esta tela com `?selecao=<uuid>`.
   *
   * Por que a confirmação é AQUI e não lá: o app não deve saber cobrar. Tarifa varia por tenant
   * e por filho, crédito muda, checkout é web. Se as duas pontas calculassem, a que o cliente vê
   * primeiro seria a errada.
   */
  const router = useRouter()
  const params = useSearchParams()
  const selecaoDoApp = params.get('selecao')
  const [carregandoSelecao, setCarregandoSelecao] = useState(false)
  // Qual produto está aberto no painel lateral. null = fechado.
  const [espiando, setEspiando] = useState<ProdutoDoCatalogo | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setBuscaDebounced(busca.trim()), 350)
    return () => clearTimeout(t)
  }, [busca])

  useEffect(() => {
    setSelecionados(new Set())
    setBusca('')
    setPage(1)
  }, [company.company_id, tenantId])

  useEffect(() => {
    setPage(1)
  }, [buscaDebounced, situacao, soDivergentes])

  useEffect(() => {
    let cancelado = false
    setLoading(true)
    const params = new URLSearchParams({
      company_id: company.company_id,
      tenant_id: String(tenantId),
      page: String(page),
      page_size: String(pageSize),
    })
    if (buscaDebounced) params.set('search', buscaDebounced)
    if (situacao === 'pendentes') params.set('only_pending', '1')
    if (situacao === 'auditados') params.set('only_audited', '1')
    if (soDivergentes) params.set('only_divergent', '1')
    if (ordemSituacao) params.set('order_by', ordemSituacao)

    api
      .get<Resposta>(`/catalog-products-list?${params.toString()}`)
      .then((r) => {
        if (cancelado) return
        setProdutos(r.produtos ?? [])
        setTotal(r.total ?? 0)
        if (r.cobertura) setCobertura(r.cobertura)
        setAuditadosNoTotal(r.auditados_no_total ?? 0)
        setConexao({
          desktop_ok: r.desktop_ok,
          desktop_motivo: r.desktop_motivo,
          parcial: r.parcial,
          responderam: r.responderam,
          consultados: r.consultados,
        })
      })
      .catch((e) => {
        if (!cancelado) toast.error(e instanceof Error ? e.message : 'Erro ao carregar os produtos')
      })
      .finally(() => {
        if (!cancelado) setLoading(false)
      })
    return () => {
      cancelado = true
    }
  }, [company.company_id, tenantId, page, pageSize, buscaDebounced, situacao, soDivergentes, ordemSituacao, refreshKey])

  // Carrega a seleção que o app mandou e já abre a confirmação — o contador clicou "enviar"
  // no Desktop; ele espera continuar de onde parou, não recomeçar a escolha.
  useEffect(() => {
    if (!selecaoDoApp || !tenantId) return
    let cancelado = false
    setCarregandoSelecao(true)
    api
      .get<{
        ok: boolean
        motivo?: string
        product_keys?: string[]
        quantas?: number
      }>(`/catalog-selection-get?selection_id=${selecaoDoApp}&tenant_id=${tenantId}`)
      .then((r) => {
        if (cancelado) return
        if (!r.ok) {
          // Cada motivo tem uma saída diferente, e mandar "erro" genérico faria o contador
          // tentar de novo a coisa errada.
          toast.error(
            r.motivo === 'expirada'
              ? 'Esta seleção expirou. Refaça a escolha no app e envie de novo.'
              : r.motivo === 'ja_enviada'
                ? 'Esta seleção já foi enviada para auditoria.'
                : 'Não encontrei esta seleção.',
          )
          return
        }
        setSelecionados(new Set(r.product_keys ?? []))
        setConfirmando(true)
      })
      .catch((e) => {
        if (!cancelado) toast.error(e instanceof Error ? e.message : 'Erro ao abrir a seleção')
      })
      .finally(() => {
        if (!cancelado) setCarregandoSelecao(false)
      })
    return () => {
      cancelado = true
    }
  }, [selecaoDoApp, tenantId])

  const marcar = useCallback((chave: string, marcado: boolean) => {
    setSelecionados((atual) => {
      const novo = new Set(atual)
      if (marcado) novo.add(chave)
      else novo.delete(chave)
      return novo
    })
  }, [])

  const paginaToda = produtos.length > 0 && produtos.every((p) => selecionados.has(p.chave))

  const marcarPagina = useCallback(() => {
    setSelecionados((atual) => {
      const novo = new Set(atual)
      if (paginaToda) produtos.forEach((p) => novo.delete(p.chave))
      else produtos.forEach((p) => novo.add(p.chave))
      return novo
    })
  }, [paginaToda, produtos])

  // Só os que ainda não foram auditados entram na conta: produto pago não é cobrado de novo
  // (1× por empresa). Mostrar o total cheio faria a tela pedir dinheiro que não vamos cobrar.
  const chavesSelecionadas = useMemo(() => [...selecionados], [selecionados])
  const aCobrar = useMemo(
    () => produtos.filter((p) => selecionados.has(p.chave) && !p.ja_auditado).length,
    [produtos, selecionados],
  )

  async function enviarParaAuditoria() {
    setConfirmando(false)
    setEnviando(true)
    try {
      const r = await api.post<{ ok: boolean; enviados?: number; cobrados?: number; motivo?: string }>(
        '/catalog-audit-selected',
        {
          company_id: company.company_id,
          tenant_id: tenantId,
          product_keys: chavesSelecionadas,
        },
      )
      if (!r.ok) {
        // Sem crédito não é erro do sistema: é um recado com saída. Mandar só o toast deixaria o
        // contador sem saber o que fazer com a seleção que ele acabou de montar.
        const semCredito = (r.motivo ?? '').toLowerCase().includes('credito')
        toast.error(r.motivo ?? 'Não foi possível enviar para auditoria', {
          action: semCredito
            ? { label: 'Comprar créditos', onClick: () => router.push('/credits') }
            : undefined,
        })
        return
      }
      const enviados = r.enviados ?? 0
      if (enviados === 0) {
        toast.warning('Nenhum produto entrou na fila — todos já haviam sido auditados.')
      } else {
        toast.success(
          `${enviados} produto(s) enviados para auditoria${
            r.cobrados ? ` — ${r.cobrados} cobrado(s)` : ' — sem custo, já estavam pagos'
          }.`,
        )
      }
      setSelecionados(new Set())
      setRefreshKey((k) => k + 1)
      // Tira o ?selecao= da URL: sem isso, um F5 reabriria a confirmação de algo já enviado.
      if (selecaoDoApp) router.replace(window.location.pathname)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao enviar para auditoria')
    } finally {
      setEnviando(false)
    }
  }

  if (verRelatorio) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-[12px] text-[var(--text-secondary)]">
            Relatório dos produtos já auditados desta empresa.
          </p>
          <Button variant="outline" size="sm" onClick={() => setVerRelatorio(false)}>
            <Icon name="arrowLeft" size={12} /> Voltar ao catálogo
          </Button>
        </div>
        <CustomReportView tenantId={tenantId} lockedCompanyId={company.company_id} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {/* ── Cobertura: a régua do "quanto falta" ─────────────────────────────────────────── */}
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
        {cobertura ? (
          <>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[13px] font-medium">
                {percentualHonesto(cobertura.auditados, cobertura.no_cadastro)} auditado
              </span>
              <span className="hf-tabular text-[12px] text-[var(--text-secondary)]">
                {cobertura.auditados.toLocaleString('pt-BR')} auditados ·{' '}
                {cobertura.pendentes.toLocaleString('pt-BR')} a auditar ·{' '}
                {cobertura.no_cadastro.toLocaleString('pt-BR')} no cadastro
              </span>
            </div>
            {/* A barra segue o mesmo cuidado do texto: só fica cheia e verde quando NÃO falta
                nenhum produto. Uma barra cheia com um item pendente anuncia trabalho terminado
                que não terminou — e é nela que o olho bate primeiro. */}
            <Progress
              value={cobertura.pendentes === 0 ? 100 : Math.min(99, cobertura.percentual)}
              tone={cobertura.pendentes === 0 ? 'success' : 'primary'}
            />
          </>
        ) : (
          /* Sem o Desktop não existe denominador. "0% auditado" seria um número falso; o certo é
             mostrar só o que sabemos com certeza — o que já foi pago. */
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-[13px] font-medium">
              {auditadosNoTotal.toLocaleString('pt-BR')} produto(s) auditados
            </span>
            <span className="text-[12px] text-[var(--text-tertiary)]">
              A cobertura só aparece com o app do contador ligado — o total do cadastro é ele que sabe.
            </span>
          </div>
        )}
      </div>

      <StatusConexao estado={conexao} />

      {/* ── Filtros e seleção ──────────────────────────────────────────────────────────────
          Duas faixas com papéis separados, porque numa faixa só os controles quebram a linha
          em qualquer largura e o botão de ação cai num canto aleatório:
            1ª — o que você está VENDO (busca e filtros);
            2ª — o que você está FAZENDO (seleção à esquerda, ação à direita).                  */}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="h-8 min-w-48 flex-1"
          placeholder="Buscar produto…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <ToggleGroup
          value={situacao}
          onValueChange={(v) => setSituacao(v as typeof situacao)}
          options={[
            { value: 'pendentes', label: 'A auditar' },
            { value: 'auditados', label: 'Auditados' },
            { value: 'todos', label: 'Todos' },
          ]}
        />
        <label className="flex h-8 cursor-pointer items-center gap-2 whitespace-nowrap text-[13px]">
          <Checkbox checked={soDivergentes} onCheckedChange={(v) => setSoDivergentes(!!v)} />
          Só divergentes
        </label>
        <Button variant="outline" size="sm" onClick={() => setVerRelatorio(true)}>
          <Icon name="fileText" size={12} /> Relatório
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 whitespace-nowrap text-[13px]">
            <Checkbox checked={paginaToda} onCheckedChange={marcarPagina} /> Selecionar página
          </label>
          <span className="whitespace-nowrap text-[12px] text-[var(--text-tertiary)]">
            {selecionados.size > 0 ? `${selecionados.size} selecionado(s)` : 'Nenhum selecionado'}
          </span>
          {selecionados.size > 0 && (
            <Button variant="link" size="xs" onClick={() => setSelecionados(new Set())}>
              Limpar
            </Button>
          )}
        </div>

        {isAdmin && (
          <Button
            onClick={() => setConfirmando(true)}
            disabled={selecionados.size === 0 || enviando}
          >
            {enviando ? <Spinner size={12} /> : <Icon name="upload" size={12} />} Auditar selecionados
          </Button>
        )}
      </div>

      {/* ── A lista ──────────────────────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-[var(--text-secondary)]">
          <Spinner size={14} /> Carregando produtos…
        </div>
      ) : produtos.length === 0 ? (
        /* NUNCA dizer "não existe" quando a verdade é "não consigo ver agora". */
        <EmptyState
          title={
            conexao.desktop_ok === false
              ? 'Não dá para ver os produtos agora'
              : buscaDebounced
                ? 'Nenhum resultado'
                : situacao === 'pendentes'
                  ? 'Nada a auditar'
                  : situacao === 'auditados'
                    ? 'Nenhum produto auditado ainda'
                    : 'Nenhum produto'
          }
          description={
            conexao.desktop_ok === false
              ? 'O catálogo de produtos fica no computador do contador. Abra o app Fiscerto Desktop nessa máquina para ver a lista.'
              : buscaDebounced
                ? 'Tente outro termo de busca.'
                : situacao === 'pendentes'
                  ? /* Só afirmo "já foram auditados" quando a cobertura CONCORDA. Quando ela diz
                       que faltam produtos e mesmo assim a lista volta vazia, quem está errado é o
                       sistema — e a tela tem de dizer isso, não inventar uma explicação boa. */
                    cobertura && cobertura.pendentes > 0
                    ? `A cobertura diz que faltam ${cobertura.pendentes.toLocaleString('pt-BR')} produto(s), mas a lista voltou vazia. Tente Atualizar; se continuar assim, é falha nossa.`
                    : 'Todos os produtos deste cliente já foram auditados.'
                  : situacao === 'auditados'
                    ? 'Nenhum produto deste cliente foi auditado ainda. Selecione produtos em "A auditar" e envie.'
                    : 'Baixe as notas deste cliente no app Fiscerto Desktop para o catálogo ser montado.'
          }
        />
      ) : (
        <div className="hf-table-wrap">
          <table className="hf-table">
            <thead>
              <tr>
                <th style={{ width: 36 }}></th>
                <th>Produto</th>
                <th
                  style={{ width: 150, cursor: 'pointer' }}
                  className={ordemSituacao ? 'sorted' : undefined}
                  onClick={() => {
                    setPage(1)
                    setOrdemSituacao((o) =>
                      o === null ? 'situacao' : o === 'situacao' ? 'situacao_desc' : null,
                    )
                  }}
                >
                  <span className="inline-flex items-center gap-0.5">
                    Situação
                    <span className="hf-table-sort">
                      {ordemSituacao === 'situacao' && <Icon name="chevronUp" size={12} />}
                      {ordemSituacao === 'situacao_desc' && <Icon name="chevronDown" size={12} />}
                    </span>
                  </span>
                </th>
                <th style={{ width: 52 }}></th>
              </tr>
            </thead>
            <tbody>
              {produtos.map((p) => (
                <tr key={p.chave}>
                  <td>
                    <Checkbox
                      checked={selecionados.has(p.chave)}
                      onCheckedChange={(v) => marcar(p.chave, !!v)}
                    />
                  </td>
                  <td>
                    <div>{p.descricao}</div>
                    {p.incoerente && (
                      <div className="text-[11px] text-[var(--text-tertiary)]">
                        Saiu com mais de um NCM nas notas deste cliente
                      </div>
                    )}
                  </td>
                  <td>
                    {p.ja_auditado ? (
                      <Badge variant="success">Auditado</Badge>
                    ) : (
                      <Badge variant="neutral">A auditar</Badge>
                    )}
                  </td>
                  <td>
                    {/* Só quem foi auditado tem o que mostrar. Um olhinho desabilitado em
                        1.228 linhas seria ruído em toda a tela. */}
                    {p.ja_auditado && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Ver a auditoria de ${p.descricao}`}
                        onClick={() => setEspiando(p)}
                      >
                        <Icon name="eye" size={14} />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {total > 0 && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
          onPageSizeChange={(n) => {
            setPageSize(n)
            setPage(1)
          }}
          pageSizeOptions={[20, 50, 100, 200]}
        />
      )}

      <ProdutoAuditoriaSheet
        produto={espiando}
        tenantId={tenantId}
        onOpenChange={(aberto) => {
          if (!aberto) setEspiando(null)
        }}
        onMudou={() => setRefreshKey((k) => k + 1)}
      />

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Enviar {selecionados.size} produto(s) para auditoria?</AlertDialogTitle>
            <AlertDialogDescription>
              {aCobrar === 0
                ? 'Todos os selecionados desta página já foram auditados antes — não haverá nova cobrança.'
                : `Produtos já auditados não são cobrados de novo. O valor exato é calculado no servidor no momento do envio.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={enviarParaAuditoria}>Enviar para auditoria</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
