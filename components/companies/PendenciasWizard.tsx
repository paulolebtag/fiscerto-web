'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { CheckboxField } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { RadioFieldGroup } from '@/components/ui/radio-group'
import { Spinner } from '@/components/ui/spinner'

/**
 * **Pendências do contador, uma pergunta por vez** (tarefa 27, pedido do Paulo em 10/10/2026).
 *
 * A lista mostra tudo aberto ao mesmo tempo; aqui o contador vê UMA decisão em tela cheia, confirma e
 * a próxima aparece. Menu lateral e topo continuam: isto ocupa só a área de conteúdo da página.
 *
 * Só apresentação. Quem monta as perguntas, os grupos e a ordem é o banco (`pendencias_da_empresa`);
 * quem valida e grava a resposta é `responder_pendencia_v5`. Este componente escolhe qual item mostrar
 * agora e manda a escolha pelo `onResponder` da página — nada de NCM montado ou validado aqui.
 *
 * Ordem (a mesma da lista, de cima para baixo): perguntas da loja → grupos → produto a produto.
 * Uma resposta de cima fecha vários de baixo, por isso vem antes.
 *
 * "Confirmar" é um passo à parte de propósito: a resposta enviada não pode ser desfeita por esta tela,
 * e num ritmo de fila um clique errado custaria caro.
 */

export type Opcao = { ncm?: string | null; chave?: string | null; rotulo: string }

export type PerguntaDaEmpresa = {
  ppg_id: string
  chave: string
  texto: string
  opcoes: Opcao[]
  produtos: number
  respondida: boolean
  resposta: string | null
}

export type Pendencia = {
  ppd_id: string
  nome: string
  tipo: string
  grupo: string | null
  pergunta: string | null
  opcoes: Opcao[]
  motivo: string | null
  pergunta_empresa: string | null
  status: 'aberta' | 'respondida'
  resposta_ncm: string | null
}

/** (v5) Pendências abertas com a mesma decisão — o banco agrupa, a tela só mostra. */
export type Grupo = {
  grupo: string
  titulo: string | null
  abertas: number
  opcoes: { ncm: string; rotulo: string; itens: number }[]
  itens: { ppd_id: string; nome: string }[]
}

export type RespostaPendencias = {
  perguntas_empresa: PerguntaDaEmpresa[]
  grupos?: Grupo[]
  pendencias: Pendencia[]
  abertas: number
  respondidas: number
  total: number
  company_nome?: string
  total_paginavel?: number
  page?: number
  page_size?: number
}

/** Copia o nome do produto: o contador cola no Google para decidir entre as opções. */
export function BotaoCopiar({ texto }: { texto: string }) {
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
      toast.success('Nome copiado')
    } catch {
      toast.error('Não consegui copiar')
    }
  }
  return (
    <button
      type="button"
      className="hf-icon-btn"
      aria-label={`Copiar o nome: ${texto}`}
      title="Copiar o nome"
      onClick={copiar}
    >
      <Icon name="copy" size={12} />
    </button>
  )
}

type Passo =
  | { tipo: 'loja'; chave: string; p: PerguntaDaEmpresa }
  | { tipo: 'grupo'; chave: string; g: Grupo }
  | { tipo: 'produto'; chave: string; d: Pendencia }

type Feito = { chave: string; titulo: string; resposta: string }

const ncmFormatado = (n: string) => (n.length === 8 ? `${n.slice(0, 4)}.${n.slice(4, 6)}.${n.slice(6)}` : n)
const ROTULO_DO_TIPO: Record<Passo['tipo'], string> = {
  loja: 'Sobre esta loja',
  grupo: 'Produtos parecidos',
  produto: 'Produto',
}

export function PendenciasWizard({
  dados,
  atualizando,
  onResponder,
  onSair,
}: {
  dados: RespostaPendencias
  /** A página está recarregando a lista depois de uma resposta (só mostra um giro discreto). */
  atualizando?: boolean
  /** Manda a escolha para o backend. Devolve `true` quando a resposta foi aceita. */
  onResponder: (corpo: Record<string, string>) => Promise<boolean>
  onSair: () => void
}) {
  /** Passos que o contador pulou nesta visita (voltam em "Rever as que pulei"). */
  const [pulados, setPulados] = useState<string[]>([])
  /** Passos já enviados nesta visita: somem na hora, sem esperar a lista recarregar. */
  const [resolvidos, setResolvidos] = useState<string[]>([])
  /** O que foi respondido nesta visita, para o botão "Anterior". */
  const [feitos, setFeitos] = useState<Feito[]>([])
  /** Índice em `feitos` quando o contador está revendo uma resposta; `null` = pergunta atual. */
  const [revendo, setRevendo] = useState<number | null>(null)
  const [escolha, setEscolha] = useState('')
  const [fora, setFora] = useState<string[]>([])
  const [verItens, setVerItens] = useState(false)
  const [enviando, setEnviando] = useState(false)

  const fila = useMemo<Passo[]>(() => {
    const fora_ = new Set([...pulados, ...resolvidos])
    const passos: Passo[] = [
      ...dados.perguntas_empresa
        .filter((p) => !p.respondida)
        .map((p): Passo => ({ tipo: 'loja', chave: `loja:${p.ppg_id}`, p })),
      ...(dados.grupos ?? []).map((g): Passo => ({ tipo: 'grupo', chave: `grupo:${g.grupo}`, g })),
      ...dados.pendencias
        .filter((d) => d.status === 'aberta')
        .map((d): Passo => ({ tipo: 'produto', chave: `produto:${d.ppd_id}`, d })),
    ]
    return passos.filter((x) => !fora_.has(x.chave))
  }, [dados, pulados, resolvidos])

  const atual = fila[0] ?? null
  const chaveAtual = atual?.chave ?? ''

  // pergunta nova = escolha limpa
  useEffect(() => {
    setEscolha('')
    setFora([])
    setVerItens(false)
  }, [chaveAtual])

  const opcoes = useMemo(() => {
    if (!atual) return [] as { valor: string; rotulo: string }[]
    if (atual.tipo === 'loja') return atual.p.opcoes.map((o) => ({ valor: o.chave ?? '', rotulo: o.rotulo })).filter((o) => o.valor)
    if (atual.tipo === 'grupo') return atual.g.opcoes.map((o) => ({ valor: o.ncm, rotulo: o.rotulo }))
    return atual.d.opcoes.filter((o) => o.ncm).map((o) => ({ valor: o.ncm ?? '', rotulo: o.rotulo }))
  }, [atual])

  /** "outro NCM" só existe onde o contrato permite: nos grupos e nos produtos com a opção `ncm: null`. */
  const aceitaOutro = atual?.tipo === 'grupo' || (atual?.tipo === 'produto' && atual.d.opcoes.some((o) => !o.ncm))
  const escolhaEhOpcao = opcoes.some((o) => o.valor === escolha)
  const marcados = useMemo(
    () => (atual?.tipo === 'grupo' ? atual.g.itens.filter((i) => !fora.includes(i.ppd_id)) : []),
    [atual, fora],
  )
  const pronto =
    !!atual &&
    (atual.tipo === 'loja' ? escolhaEhOpcao : escolha.length === 8) &&
    (atual.tipo !== 'grupo' || marcados.length > 0)

  const confirmar = useCallback(async () => {
    if (!atual || !pronto || enviando) return
    const rotulo = opcoes.find((o) => o.valor === escolha)?.rotulo ?? ncmFormatado(escolha)
    let corpo: Record<string, string>
    let titulo: string
    let some: string[] = [atual.chave]
    if (atual.tipo === 'loja') {
      corpo = { ppg_id: atual.p.ppg_id, chave: escolha }
      titulo = atual.p.texto
    } else if (atual.tipo === 'grupo') {
      corpo = { ppd_id: marcados[0]?.ppd_id ?? '', ncm: escolha, aplicar_grupo: 'true', excluir: fora.join(',') }
      titulo = atual.g.titulo ?? atual.g.grupo
      some = [...some, ...marcados.map((i) => `produto:${i.ppd_id}`)]
    } else {
      corpo = { ppd_id: atual.d.ppd_id, ncm: escolha }
      titulo = atual.d.nome
    }
    setEnviando(true)
    try {
      if (await onResponder(corpo)) {
        setFeitos((f) => [...f, { chave: atual.chave, titulo, resposta: rotulo }])
        setResolvidos((r) => [...r, ...some])
      }
    } finally {
      setEnviando(false)
    }
  }, [atual, pronto, enviando, opcoes, escolha, marcados, fora, onResponder])

  const pular = useCallback(() => {
    if (atual) setPulados((p) => [...p, atual.chave])
  }, [atual])

  // Atalhos: 1–9 escolhe a opção, Enter confirma. Não rouba a tecla de quem está digitando num campo.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (revendo !== null || !atual) return
      const alvo = e.target as HTMLElement | null
      const digitando = !!alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.isContentEditable)
      // Enter num botão comum já é o clique dele; na opção (radio) ou fora de qualquer controle, confirma
      const botaoComum = !!alvo && alvo.tagName === 'BUTTON' && alvo.getAttribute('role') !== 'radio'
      if (e.key === 'Enter' && pronto && !botaoComum) {
        e.preventDefault()
        void confirmar()
        return
      }
      if (digitando || e.ctrlKey || e.metaKey || e.altKey) return
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= opcoes.length) {
        e.preventDefault()
        setEscolha(opcoes[n - 1].valor)
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [atual, opcoes, pronto, confirmar, revendo])

  const andamento = dados.total > 0 ? Math.round((dados.respondidas / dados.total) * 100) : 0
  const visto = revendo !== null ? feitos[revendo] : null

  return (
    <div className="flex min-h-[calc(100vh-230px)] flex-col gap-3">
      {/* ---- barra de cima: onde estou e a saída para a lista ---- */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
            <span className="hf-tabular">
              {dados.abertas.toLocaleString('pt-BR')} aguardando · {dados.respondidas.toLocaleString('pt-BR')} respondido(s)
            </span>
            {atualizando ? <Spinner size={12} /> : null}
          </div>
          <Progress value={andamento} tone="success" aria-label={`${andamento}% respondido`} />
        </div>
        <Button variant="outline" onClick={onSair}>
          <Icon name="x" size={12} /> Sair para a lista
        </Button>
      </div>

      <Card className="flex flex-1 flex-col">
        <CardContent className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-4 py-8">
          {visto ? (
            // ---- revendo uma resposta desta visita ----
            <>
              <Badge variant="success" className="self-start">
                Respondida nesta visita · {revendo! + 1} de {feitos.length}
              </Badge>
              <p className="text-[length:var(--text-xl)] font-medium">{visto.titulo}</p>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Você respondeu: <span className="font-medium text-[var(--text-primary)]">{visto.resposta}</span>
              </p>
              <p className="text-[12px] text-[var(--text-tertiary)]">
                A resposta já foi enviada e não pode ser alterada por esta tela.
              </p>
            </>
          ) : !atual ? (
            // ---- acabou a fila ----
            pulados.length > 0 ? (
              <EmptyState
                icon={<Icon name="flag" size={24} />}
                title={`Você pulou ${pulados.length} pergunta(s)`}
                description="As outras desta página já foram respondidas."
                action={
                  <Button onClick={() => setPulados([])}>
                    <Icon name="refresh" size={12} /> Rever as que pulei
                  </Button>
                }
              />
            ) : dados.abertas > 0 && !atualizando ? (
              <EmptyState
                icon={<Icon name="inbox" size={24} />}
                title="Buscando as próximas"
                description="Ainda há pendências abertas nesta empresa. Se elas não aparecerem, volte para a lista."
              />
            ) : atualizando ? (
              <div className="flex items-center justify-center gap-2 text-[13px] text-[var(--text-secondary)]">
                <Spinner size={14} /> Atualizando…
              </div>
            ) : (
              <EmptyState
                icon={<Icon name="checkCircle" size={24} />}
                title="Tudo respondido"
                description="Não há mais pendências abertas nesta empresa."
              />
            )
          ) : (
            // ---- a pergunta da vez ----
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={atual.tipo === 'produto' ? 'neutral' : 'info'}>{ROTULO_DO_TIPO[atual.tipo]}</Badge>
                {atual.tipo === 'loja' ? (
                  <span className="text-[12px] text-[var(--text-tertiary)]">
                    {atual.p.produtos.toLocaleString('pt-BR')} produto(s) dependem desta resposta
                  </span>
                ) : null}
                {atual.tipo === 'grupo' ? (
                  <span className="text-[12px] text-[var(--text-tertiary)]">
                    {(atual.g.abertas - fora.length).toLocaleString('pt-BR')} produto(s) recebem a mesma resposta
                  </span>
                ) : null}
              </div>

              {atual.tipo === 'produto' ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[length:var(--text-2xl)] font-medium leading-tight">{atual.d.nome}</span>
                    <BotaoCopiar texto={atual.d.nome} />
                  </div>
                  {atual.d.pergunta ? <p className="text-[14px] text-[var(--text-secondary)]">{atual.d.pergunta}</p> : null}
                  {atual.d.motivo ? <p className="text-[12px] text-[var(--text-tertiary)]">{atual.d.motivo}</p> : null}
                </>
              ) : (
                <p className="text-[length:var(--text-xl)] font-medium leading-snug">
                  {atual.tipo === 'loja' ? atual.p.texto : atual.g.titulo ?? atual.g.grupo}
                </p>
              )}

              {atual.tipo === 'grupo' ? (
                <div className="flex flex-col gap-1">
                  <Button size="xs" variant="ghost" className="self-start" onClick={() => setVerItens((v) => !v)}>
                    <Icon name={verItens ? 'chevronUp' : 'chevronDown'} size={12} />
                    {verItens ? 'Esconder os produtos' : `Ver os ${atual.g.abertas} produtos e tirar exceções`}
                  </Button>
                  {verItens ? (
                    <div className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-[var(--radius-sm)] border border-[var(--border-subtle)] p-2">
                      {atual.g.itens.map((i) => (
                        // o copiar fica FORA do label: clicar no nome marca/desmarca
                        <div key={i.ppd_id} className="flex items-center gap-1">
                          <CheckboxField
                            label={i.nome}
                            checked={!fora.includes(i.ppd_id)}
                            onCheckedChange={(v) =>
                              setFora((m) => (v ? m.filter((x) => x !== i.ppd_id) : [...m, i.ppd_id]))
                            }
                          />
                          <BotaoCopiar texto={i.nome} />
                        </div>
                      ))}
                      {atual.g.abertas > atual.g.itens.length ? (
                        <span className="text-[11px] text-[var(--text-tertiary)]">
                          mostrando {atual.g.itens.length} de {atual.g.abertas}; os demais também recebem a resposta
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <RadioFieldGroup
                aria-label="Opções de resposta"
                value={escolhaEhOpcao ? escolha : ''}
                onValueChange={setEscolha}
                options={opcoes.map((o, i) => ({
                  value: o.valor,
                  label: <span className="text-[14px]">{o.rotulo}</span>,
                  hint: i < 9 ? `tecla ${i + 1}` : undefined,
                }))}
              />

              {aceitaOutro ? (
                <div className="flex items-center gap-2">
                  <span className="text-[12px] text-[var(--text-secondary)]">ou outro NCM:</span>
                  <Input
                    value={escolhaEhOpcao ? '' : escolha}
                    onChange={(e) => setEscolha(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
                    placeholder="8 dígitos"
                    aria-label="Outro NCM"
                    className="w-32 hf-mono"
                    inputMode="numeric"
                  />
                </div>
              ) : null}

              {atual.tipo === 'produto' && atual.d.pergunta_empresa ? (
                <p className="text-[11px] text-[var(--text-tertiary)]">
                  Este produto também é resolvido pela pergunta da loja, se você voltar a ela pela lista.
                </p>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      {/* ---- barra de baixo: anterior · pular · confirmar ---- */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          disabled={feitos.length === 0 || revendo === 0}
          onClick={() => setRevendo((r) => (r === null ? feitos.length - 1 : Math.max(0, r - 1)))}
        >
          <Icon name="arrowLeft" size={12} /> Anterior
        </Button>
        {visto ? (
          <>
            <Button
              variant="ghost"
              onClick={() => setRevendo((r) => (r === null || r >= feitos.length - 1 ? null : r + 1))}
            >
              Seguinte <Icon name="arrowRight" size={12} />
            </Button>
            <span className="flex-1" />
            <Button onClick={() => setRevendo(null)}>Voltar para a pergunta atual</Button>
          </>
        ) : (
          <>
            <span className="flex-1 text-[11px] text-[var(--text-tertiary)]">
              {atual ? 'Atalhos: 1 a 9 escolhe a opção · Enter confirma' : ''}
            </span>
            <Button variant="outline" disabled={!atual || enviando} onClick={pular}>
              Pular <Icon name="arrowRight" size={12} />
            </Button>
            <Button size="lg" disabled={!pronto || enviando} onClick={() => void confirmar()}>
              {enviando ? <Spinner size={12} /> : <Icon name="check" size={14} />}
              {atual?.tipo === 'grupo' && pronto
                ? `Confirmar para ${atual.g.abertas - fora.length} produto(s)`
                : 'Confirmar e avançar'}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
