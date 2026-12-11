'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CheckboxField } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { Pagination } from '@/components/ui/pagination'
import { Spinner } from '@/components/ui/spinner'
import { BotaoCopiar, PendenciasWizard, type RespostaPendencias } from '@/components/companies/PendenciasWizard'
import { api } from '@/lib/api'
import { useTenant } from '@/contexts/TenantContext'

/**
 * **Pendências do contador** — os produtos cujo nome não basta para decidir o NCM.
 *
 * Contrato: `CONTRATO_PENDENCIAS_CONTADOR.md` (sessão do motor, 01/10/2026). "CARNE BOV ACEM 2A
 * KG" é resfriada ou congelada? O nome não diz, e o NCM muda. Em vez de chutar, o motor pergunta.
 *
 * Por que é tela própria da empresa, e não um bloco dentro da aba Produtos (decisão do Paulo,
 * 01/10): são 478 pendências só no primeiro cliente. Dentro da aba, o contador pagina produto e
 * pergunta no mesmo lugar, e um paginador rouba a página do outro.
 *
 * **Duas alturas de pergunta, e a ordem importa.** Primeiro as da EMPRESA — uma resposta fecha
 * dezenas de produtos de uma vez ("como esta loja vende carne?" resolve 68). Depois as de
 * produto, uma a uma. Enterrar a pergunta da empresa embaixo faria o contador responder 68 vezes
 * o que podia responder uma.
 *
 * Fronteira: **quem decide e grava é a função do banco.** Aqui não se monta NCM nem se valida
 * código — o front manda a escolha e mostra o que voltou.
 *
 * **(v5) Responder em grupo.** As dúvidas que o motor manda para cá vêm agrupadas por família/atributo
 * (o banco monta os `grupos`). O contador escolhe o NCM uma vez, desmarca as exceções e manda: quem
 * aplica a todos — e só dentro da MESMA empresa — é a função `responder_pendencia_v5`, não esta tela.
 *
 * **(tarefa 27) Dois modos.** "Uma a uma" (`PendenciasWizard`): uma decisão por vez em tela cheia, é o modo
 * de entrada quando há pendência aberta. "Lista": tudo aberto, como sempre foi. O contador troca quando quiser
 * e a tela lembra a escolha. Os dois mandam a resposta pelo MESMO `responder` abaixo.
 */

type Resposta = RespostaPendencias

/** Onde a escolha lista × uma-a-uma fica guardada (preferência de tela, por navegador). */
const CHAVE_MODO = 'hf.pendencias.modo'
type Modo = 'wizard' | 'lista'

export default function PendenciasPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { selectedTenant } = useTenant()
  const tenantId = selectedTenant?.tenant_id

  const [dados, setDados] = useState<Resposta | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  /** Qual pendência/pergunta está sendo gravada — trava só o botão clicado, não a tela toda. */
  const [gravando, setGravando] = useState<string | null>(null)
  /** O NCM digitado em "outro NCM", por pendência. */
  const [outro, setOutro] = useState<Record<string, string>>({})
  /** (v5) Por grupo: o NCM escolhido e os produtos que o contador DESMARCOU (exceções). */
  const [escolhaGrupo, setEscolhaGrupo] = useState<Record<string, string>>({})
  const [desmarcados, setDesmarcados] = useState<Record<string, string[]>>({})
  const [abertoGrupo, setAbertoGrupo] = useState<string | null>(null)
  const [modo, setModo] = useState<Modo>('wizard')

  // a preferência é só de tela: sem storage (aba privada, bloqueado) fica no padrão
  useEffect(() => {
    try {
      if (window.localStorage.getItem(CHAVE_MODO) === 'lista') setModo('lista')
    } catch {}
  }, [])
  const trocarModo = (novo: Modo) => {
    setModo(novo)
    if (novo === 'lista') setPage(1)
    try {
      window.localStorage.setItem(CHAVE_MODO, novo)
    } catch {}
  }
  // no modo uma-a-uma a fila sai sempre do começo: o banco devolve as abertas primeiro
  const pagina = modo === 'wizard' ? 1 : page
  const tamanho = modo === 'wizard' ? 100 : pageSize

  const carregar = useCallback(() => {
    if (!tenantId) return
    setCarregando(true)
    api
      .get<Resposta>(
        `/pendencias-list?company_id=${params.id}&tenant_id=${tenantId}` +
          `&page=${pagina}&page_size=${tamanho}`,
      )
      .then(setDados)
      .catch((e) => {
        setDados(null)
        toast.error(e instanceof Error ? e.message : 'Não consegui carregar as pendências')
      })
      .finally(() => setCarregando(false))
  }, [params.id, tenantId, pagina, tamanho])

  useEffect(carregar, [carregar])

  /**
   * Manda a escolha para o banco. Um caminho só para os dois tipos de resposta: a diferença
   * (produto × empresa) é qual id vai no corpo, e quem decide isso é o flow.
   *
   * `ok: false` não é falha de sistema — é a função dizendo "essa pendência já foi respondida"
   * ou "esse NCM não existe na árvore". Vira aviso, não erro vermelho de servidor.
   */
  const responder = async (corpo: Record<string, string>, id: string, discreto = false): Promise<boolean> => {
    if (!tenantId) return false
    setGravando(id)
    try {
      const r = await api.post<{ ok: boolean; erro?: string; pendencias_respondidas?: number; itens_reavaliados?: number }>(
        '/pendencias-responder',
        { company_id: params.id, tenant_id: tenantId, ...corpo },
      )
      if (!r?.ok) {
        toast.warning(r?.erro ?? 'A resposta não foi aceita')
        return false
      }
      if (typeof r.pendencias_respondidas === 'number') {
        toast.success(
          r.pendencias_respondidas > 0
            ? `${r.pendencias_respondidas} produto(s) resolvidos de uma vez`
            : 'Anotado. Os produtos serão respondidos um a um.',
        )
      } else if (!discreto) {
        toast.success('Respondido')
      }
      carregar()
      return true
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não consegui gravar a resposta')
      return false
    } finally {
      setGravando(null)
    }
  }

  if (!tenantId) {
    return <PageHeader title="Pendências do contador" description="Selecione um cliente." />
  }

  const perguntas = dados?.perguntas_empresa ?? []
  const grupos = dados?.grupos ?? []
  const tituloDoGrupo = (g: string | null) =>
    !g ? null : grupos.find((x) => x.grupo === g)?.titulo ?? (/^(familia|opcoes):/.test(g) ? null : g)
  const pendencias = dados?.pendencias ?? []
  const total = dados?.total ?? 0
  /** Uma a uma só faz sentido com algo aberto; sem pendência aberta a lista mostra o histórico. */
  const umaAUma = modo === 'wizard' && !!dados && dados.abertas > 0

  return (
    <>
      <PageHeader
        title="Pendências do contador"
        description={
          dados?.company_nome
            ? `${dados.company_nome} · ${dados.abertas} aguardando resposta`
            : 'Produtos cujo nome não basta para decidir o NCM.'
        }
        actions={
          <>
            {umaAUma ? null : (dados?.abertas ?? 0) > 0 ? (
              <Button onClick={() => trocarModo('wizard')}>
                <Icon name="zap" size={12} /> Responder uma a uma
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => router.push(`/companies/${params.id}`)}>
              <Icon name="arrowLeft" size={12} /> Voltar para a empresa
            </Button>
          </>
        }
      />

      {carregando && !dados ? (
        <div className="flex items-center gap-2 py-10 text-sm text-[var(--text-secondary)]">
          <Spinner size={14} /> Carregando…
        </div>
      ) : umaAUma && dados ? (
        <PendenciasWizard
          dados={dados}
          atualizando={carregando}
          onResponder={(corpo) => responder(corpo, 'wizard', true)}
          onSair={() => trocarModo('lista')}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {/* ---- as perguntas da EMPRESA: uma resposta fecha dezenas ---- */}
          {perguntas.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">
                  Sobre esta loja
                  <Badge variant="info" className="ml-2">
                    resolve vários de uma vez
                  </Badge>
                </CardTitle>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Responder aqui fecha todos os produtos ligados à pergunta, cada um com o seu NCM.
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {perguntas.map((p) => (
                  <div key={p.ppg_id} className="flex flex-col gap-2">
                    <p className="text-[13px]">{p.texto}</p>
                    <p className="text-[12px] text-[var(--text-tertiary)]">
                      {p.produtos.toLocaleString('pt-BR')} produto(s) dependem desta resposta
                    </p>
                    {p.respondida ? (
                      <Badge variant="success" className="self-start">
                        respondido: {p.resposta}
                      </Badge>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {p.opcoes.map((o) => (
                          <Button
                            key={o.chave ?? o.rotulo}
                            size="sm"
                            variant="outline"
                            disabled={gravando === p.ppg_id}
                            onClick={() =>
                              responder({ ppg_id: p.ppg_id, chave: o.chave ?? '' }, p.ppg_id)
                            }
                          >
                            {o.rotulo}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {/* ---- (v5) GRUPOS: o mesmo NCM para vários produtos parecidos de uma vez ---- */}
          {grupos.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">
                  Responder em grupo
                  <Badge variant="info" className="ml-2">
                    produtos parecidos
                  </Badge>
                </CardTitle>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Escolha o NCM uma vez para todos os produtos do grupo. Desmarque os que forem diferentes:
                  eles continuam abaixo para responder um a um.
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {grupos.map((g) => {
                  const fora = desmarcados[g.grupo] ?? []
                  const marcados = g.itens.filter((i) => !fora.includes(i.ppd_id))
                  const ncm = escolhaGrupo[g.grupo] ?? ''
                  const aberto = abertoGrupo === g.grupo
                  return (
                    <div
                      key={g.grupo}
                      className="flex flex-col gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-medium">{g.titulo ?? g.grupo}</span>
                        <Badge variant="neutral">{g.abertas} produto(s)</Badge>
                        <Button size="xs" variant="ghost" onClick={() => setAbertoGrupo(aberto ? null : g.grupo)}>
                          {aberto ? 'esconder produtos' : 'ver produtos'}
                        </Button>
                      </div>

                      {aberto ? (
                        <div className="flex flex-col gap-1 pl-1">
                          {g.itens.map((i) => (
                            // o botão de copiar fica FORA do label: clicar no nome marca/desmarca
                            <div key={i.ppd_id} className="flex items-center gap-1">
                              <CheckboxField
                                label={i.nome}
                                checked={!fora.includes(i.ppd_id)}
                                onCheckedChange={(v) =>
                                  setDesmarcados((m) => ({
                                    ...m,
                                    [g.grupo]: v
                                      ? (m[g.grupo] ?? []).filter((x) => x !== i.ppd_id)
                                      : [...(m[g.grupo] ?? []), i.ppd_id],
                                  }))
                                }
                              />
                              <BotaoCopiar texto={i.nome} />
                            </div>
                          ))}
                          {g.abertas > g.itens.length ? (
                            <span className="text-[11px] text-[var(--text-tertiary)]">
                              mostrando {g.itens.length} de {g.abertas}; os demais também recebem a resposta
                            </span>
                          ) : null}
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-2">
                        {g.opcoes.map((o) => (
                          <Button
                            key={o.ncm}
                            size="sm"
                            variant={ncm === o.ncm ? 'default' : 'outline'}
                            onClick={() => setEscolhaGrupo((m) => ({ ...m, [g.grupo]: o.ncm }))}
                          >
                            {o.rotulo}
                          </Button>
                        ))}
                        <Input
                          value={g.opcoes.some((o) => o.ncm === ncm) ? '' : ncm}
                          onChange={(e) =>
                            setEscolhaGrupo((m) => ({
                              ...m,
                              [g.grupo]: e.target.value.replace(/[^0-9]/g, '').slice(0, 8),
                            }))
                          }
                          placeholder="outro NCM"
                          className="w-32 hf-mono"
                          inputMode="numeric"
                        />
                      </div>

                      <div>
                        <Button
                          size="sm"
                          disabled={gravando === g.grupo || ncm.length !== 8 || marcados.length === 0}
                          onClick={() =>
                            responder(
                              {
                                ppd_id: marcados[0]?.ppd_id ?? '',
                                ncm,
                                aplicar_grupo: 'true',
                                excluir: fora.join(','),
                              },
                              g.grupo,
                            )
                          }
                        >
                          <Icon name="check" size={12} />
                          {ncm.length === 8
                            ? `Aplicar ${ncm.slice(0, 4)}.${ncm.slice(4, 6)}.${ncm.slice(6)} a ${g.abertas - fora.length} produto(s)`
                            : `Escolha o NCM para os ${g.abertas - fora.length} produto(s)`}
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          ) : null}

          {/* ---- as pendências de PRODUTO, uma a uma ---- */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Produto a produto</CardTitle>
              <p className="text-[12px] text-[var(--text-secondary)]">
                {total.toLocaleString('pt-BR')} no total · {dados?.respondidas ?? 0} já respondidos
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {pendencias.length === 0 ? (
                <EmptyState
                  icon={<Icon name="checkCircle" size={24} />}
                  title="Nenhuma pendência"
                  description="O motor decidiu todos os produtos desta empresa sem precisar perguntar."
                />
              ) : (
                pendencias.map((d) => (
                  <div
                    key={d.ppd_id}
                    className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] p-3"
                  >
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-medium">{d.nome}</span>
                      <BotaoCopiar texto={d.nome} />
                      {tituloDoGrupo(d.grupo) ? <Badge variant="neutral">{tituloDoGrupo(d.grupo)}</Badge> : null}
                      {d.status === 'respondida' ? (
                        <Badge variant="success">respondido: {d.resposta_ncm}</Badge>
                      ) : null}
                    </div>

                    {d.pergunta ? (
                      <p className="mb-1 text-[13px] text-[var(--text-secondary)]">{d.pergunta}</p>
                    ) : null}
                    {d.motivo ? (
                      <p className="mb-2 text-[12px] text-[var(--text-tertiary)]">{d.motivo}</p>
                    ) : null}

                    {d.status === 'aberta' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {d.opcoes
                          .filter((o) => o.ncm)
                          .map((o) => (
                            <Button
                              key={o.ncm}
                              size="sm"
                              variant="outline"
                              disabled={gravando === d.ppd_id}
                              onClick={() =>
                                responder({ ppd_id: d.ppd_id, ncm: o.ncm ?? '' }, d.ppd_id)
                              }
                            >
                              {o.rotulo}
                            </Button>
                          ))}

                        {/* "outro NCM": a opção com `ncm: null` do contrato. O código digitado vai
                            cru para a função, que valida na árvore e recusa o que não existe. */}
                        {d.opcoes.some((o) => !o.ncm) ? (
                          <span className="flex items-center gap-1">
                            <Input
                              value={outro[d.ppd_id] ?? ''}
                              onChange={(e) =>
                                setOutro((m) => ({
                                  ...m,
                                  [d.ppd_id]: e.target.value.replace(/[^0-9]/g, '').slice(0, 8),
                                }))
                              }
                              placeholder="outro NCM"
                              className="w-32 hf-mono"
                              inputMode="numeric"
                            />
                            <Button
                              size="sm"
                              disabled={
                                gravando === d.ppd_id || (outro[d.ppd_id] ?? '').length !== 8
                              }
                              onClick={() =>
                                responder(
                                  { ppd_id: d.ppd_id, ncm: outro[d.ppd_id] ?? '' },
                                  d.ppd_id,
                                )
                              }
                            >
                              Usar
                            </Button>
                          </span>
                        ) : null}

                        {d.pergunta_empresa ? (
                          <span className="text-[11px] text-[var(--text-tertiary)]">
                            ou responda de uma vez pela pergunta da loja, acima
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))
              )}

              {total > pageSize ? (
                <Pagination
                  page={page}
                  pageSize={pageSize}
                  total={total}
                  onPageChange={setPage}
                  onPageSizeChange={(n) => {
                    setPageSize(n)
                    setPage(1)
                  }}
                />
              ) : null}
            </CardContent>
          </Card>
        </div>
      )}
    </>
  )
}
