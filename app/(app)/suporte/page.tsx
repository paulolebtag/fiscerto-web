'use client'

/**
 * P6.1 — Suporte / chamados.
 *
 * O ROTEAMENTO é do backend: um escritório filho abre chamado para o escritório pai; um pai
 * abre para o Hubfiscal. Esta tela nunca escolhe destino — só mostra os dois lados que o
 * backend devolveu ("meus" e "recebidos"). Se o destino saísse daqui, qualquer um jogaria
 * chamado na fila de quem quisesse.
 */

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useTenant } from '@/contexts/TenantContext'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PageHeader } from '@/components/ui/page-header'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Icon } from '@/components/ui/icon'
import { ToggleGroup } from '@/components/ui/toggle-group'

interface Ticket {
  ticket_id: string
  ticket_subject: string
  ticket_status: 'open' | 'waiting_user' | 'waiting_support' | 'closed'
  ticket_priority: 'low' | 'normal' | 'high'
  ticket_category: string | null
  ticket_created_at: string
  ticket_updated_at: string
  lado: 'meu' | 'fila'
  mensagens: number
  aberto_por: string | null
}

interface Mensagem {
  msg_id: string
  body: string
  is_staff: boolean
  autor: string | null
  criado_em: string
}

interface ThreadResposta {
  ok: boolean
  ticket_id?: string
  subject?: string
  status?: Ticket['ticket_status']
  sou_autor?: boolean
  mensagens?: Mensagem[]
}

interface ListaResposta {
  tickets: Ticket[]
  meus: number
  fila_aberta: number
}

const STATUS: Record<Ticket['ticket_status'], { label: string; variant: 'neutral' | 'primary' | 'warning' | 'success' }> = {
  open: { label: 'Aberto', variant: 'primary' },
  waiting_support: { label: 'Com o suporte', variant: 'warning' },
  waiting_user: { label: 'Aguardando você', variant: 'warning' },
  closed: { label: 'Fechado', variant: 'neutral' },
}

function formatarData(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function SuportePage() {
  const { selectedTenant } = useTenant()
  const [data, setData] = useState<ListaResposta | null>(null)
  const [loading, setLoading] = useState(true)
  const [aba, setAba] = useState<'meu' | 'fila'>('meu')
  // P6.1e — por padrão esconde os fechados: a lista serve para trabalhar, e chamado fechado
  // não é trabalho pendente. Quem precisa do histórico liga o filtro.
  const [verFechados, setVerFechados] = useState(false)
  const [abrindo, setAbrindo] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [assunto, setAssunto] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [thread, setThread] = useState<ThreadResposta | null>(null)
  const [carregandoThread, setCarregandoThread] = useState(false)
  const [resposta, setResposta] = useState('')
  const [respondendo, setRespondendo] = useState(false)
  const [fechando, setFechando] = useState(false)

  const carregar = useCallback(() => {
    if (!selectedTenant) return
    setLoading(true)
    api
      .post<ListaResposta>('/support/list', { tenant_id: selectedTenant.tenant_id })
      .then(setData)
      .catch(() => toast.error('Erro ao carregar os chamados'))
      .finally(() => setLoading(false))
  }, [selectedTenant])

  useEffect(carregar, [carregar])

  const abrirThread = async (ticketId: string) => {
    if (!selectedTenant) return
    setCarregandoThread(true)
    setThread({ ok: true })   // abre o painel já, com esqueleto
    try {
      const r = await api.post<ThreadResposta>('/support/messages', {
        tenant_id: selectedTenant.tenant_id,
        ticket_id: ticketId,
      })
      if (!r.ok) {
        toast.error('Chamado não encontrado')
        setThread(null)
        return
      }
      setThread(r)
    } catch {
      toast.error('Erro ao abrir a conversa')
      setThread(null)
    } finally {
      setCarregandoThread(false)
    }
  }

  const responder = async () => {
    if (!selectedTenant || !thread?.ticket_id) return
    setRespondendo(true)
    try {
      const r = await api.post<{ ok: boolean; message?: string }>('/support/reply', {
        tenant_id: selectedTenant.tenant_id,
        ticket_id: thread.ticket_id,
        body: resposta,
      })
      if (!r.ok) {
        toast.error(r.message ?? 'Não foi possível responder')
        return
      }
      setResposta('')
      await abrirThread(thread.ticket_id)   // recarrega a conversa
      carregar()                            // e a lista, porque o status mudou
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao responder')
    } finally {
      setRespondendo(false)
    }
  }

  const fecharOuReabrir = async (reabrir: boolean) => {
    if (!selectedTenant || !thread?.ticket_id) return
    setFechando(true)
    try {
      const r = await api.post<{ ok: boolean; message?: string }>('/support/close', {
        tenant_id: selectedTenant.tenant_id,
        ticket_id: thread.ticket_id,
        reabrir,
      })
      if (!r.ok) {
        toast.error(r.message ?? 'Não foi possível alterar o chamado')
        return
      }
      toast.success(reabrir ? 'Chamado reaberto' : 'Chamado fechado')
      await abrirThread(thread.ticket_id)
      carregar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao alterar o chamado')
    } finally {
      setFechando(false)
    }
  }

  const abrirChamado = async () => {
    if (!selectedTenant) return
    setEnviando(true)
    try {
      const r = await api.post<{ ok: boolean; para_o_master?: boolean; message?: string }>(
        '/support/create',
        { tenant_id: selectedTenant.tenant_id, subject: assunto, body: mensagem },
      )
      if (!r.ok) {
        toast.error(r.message ?? 'Não foi possível abrir o chamado')
        return
      }
      // quem recebe é decidido no backend; a tela só informa para onde foi
      toast.success(r.para_o_master ? 'Chamado aberto para o Fiscerto' : 'Chamado aberto para o seu escritório')
      setAbrindo(false)
      setAssunto('')
      setMensagem('')
      carregar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao abrir o chamado')
    } finally {
      setEnviando(false)
    }
  }

  const lista = (data?.tickets ?? []).filter(
    (t) => t.lado === aba && (verFechados || t.ticket_status !== 'closed'),
  )
  const fechadosOcultos = (data?.tickets ?? []).filter(
    (t) => t.lado === aba && t.ticket_status === 'closed',
  ).length
  const temFila = (data?.tickets ?? []).some((t) => t.lado === 'fila')

  return (
    <>
      <PageHeader
        title="Suporte"
        description="Abra um chamado e acompanhe as respostas."
        actions={
          <Button onClick={() => setAbrindo(true)}>
            <Icon name="plus" size={12} /> Novo chamado
          </Button>
        }
      />

      {/* A aba "Recebidos" só existe para quem de fato recebe chamado (escritório com clientes,
          ou o master). Mostrá-la vazia para todo mundo sugeriria uma função que a pessoa não tem. */}
      <div className="mb-3 flex items-center justify-between gap-3">
        {temFila ? (
          <ToggleGroup<'meu' | 'fila'>
            value={aba}
            onValueChange={setAba}
            options={[
              { value: 'meu', label: `Meus chamados (${data?.meus ?? 0})` },
              { value: 'fila', label: `Recebidos (${data?.fila_aberta ?? 0})` },
            ]}
          />
        ) : (
          <span />
        )}
        {/* só aparece quando existe fechado para mostrar — botão que não muda nada é ruído */}
        {fechadosOcultos > 0 && !verFechados && (
          <Button variant="ghost" size="sm" onClick={() => setVerFechados(true)}>
            Ver {fechadosOcultos} fechado{fechadosOcultos > 1 ? 's' : ''}
          </Button>
        )}
        {verFechados && (
          <Button variant="ghost" size="sm" onClick={() => setVerFechados(false)}>
            Ocultar fechados
          </Button>
        )}
      </div>

      {loading && (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}

      {!loading && lista.length === 0 && (
        <EmptyState
          icon={<Icon name="inbox" size={20} />}
          title={
            fechadosOcultos > 0
              ? 'Nenhum chamado em aberto'
              : aba === 'meu'
                ? 'Nenhum chamado aberto'
                : 'Nenhum chamado recebido'
          }
          description={
            aba === 'meu'
              ? 'Quando precisar de ajuda, abra um chamado e acompanhe por aqui.'
              : 'Chamados abertos pelos seus clientes aparecem nesta aba.'
          }
        />
      )}

      {!loading && lista.length > 0 && (
        <div className="flex flex-col gap-2">
          {lista.map((t) => (
            <Card
              key={t.ticket_id}
              className="cursor-pointer transition-colors hover:border-[var(--primary-600)]"
              onClick={() => abrirThread(t.ticket_id)}
            >
              <CardContent className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{t.ticket_subject}</span>
                    <Badge variant={STATUS[t.ticket_status].variant}>
                      {STATUS[t.ticket_status].label}
                    </Badge>
                    {t.ticket_priority === 'high' && <Badge variant="danger">Urgente</Badge>}
                  </div>
                  <div className="mt-1 text-xs text-[var(--text-secondary)]">
                    {aba === 'fila' && t.aberto_por ? `${t.aberto_por} · ` : ''}
                    {t.mensagens} {t.mensagens === 1 ? 'mensagem' : 'mensagens'} ·{' '}
                    <span className="hf-tabular">{formatarData(t.ticket_updated_at)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={thread !== null} onOpenChange={(v) => !v && setThread(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{thread?.subject ?? 'Conversa'}</DialogTitle>
            {/* Sem isto é fácil responder do tenant errado e achar que o sistema errou: o mesmo
                usuário costuma estar nos dois lados, e o nome do autor é o da PESSOA. */}
            {thread?.mensagens && (
              <p className="text-xs text-[var(--text-secondary)]">
                Você está {thread.sou_autor ? 'como quem abriu' : 'atendendo'} este chamado
                {selectedTenant ? ` (${selectedTenant.tenant_name})` : ''}.
              </p>
            )}
          </DialogHeader>

          {carregandoThread && <Skeleton className="h-32 w-full" />}

          {!carregandoThread && thread?.mensagens && (
            <div className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
              {thread.mensagens.map((m) => {
                // "meu" = o lado de quem está olhando. `sou_autor` vem do backend: quem abriu o
                // chamado vê as mensagens do suporte do outro lado, e vice-versa.
                const meu = thread.sou_autor ? !m.is_staff : m.is_staff
                return (
                  <div
                    key={m.msg_id}
                    className={`rounded-[var(--radius-md)] p-3 text-sm ${
                      meu
                        ? 'ml-8 bg-[var(--primary-50)]'
                        : 'mr-8 bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <span>{meu ? 'Você' : (m.autor ?? 'Usuário removido')}</span>
                      {m.is_staff && <Badge variant="neutral">Suporte</Badge>}
                      <span className="hf-tabular">{formatarData(m.criado_em)}</span>
                    </div>
                    <p className="whitespace-pre-wrap">{m.body}</p>
                  </div>
                )
              })}
            </div>
          )}

          {thread?.status !== 'closed' && thread?.mensagens && (
            <div className="flex flex-col gap-2">
              <Textarea
                value={resposta}
                rows={3}
                onChange={(e) => setResposta(e.target.value)}
                placeholder="Escreva sua resposta"
              />
              <div className="flex justify-between">
                {/* os dois lados podem fechar: o cliente porque resolveu, o suporte porque
                    atendeu — prender o cliente a um chamado que ele quer encerrar seria pior */}
                <Button
                  variant="outline"
                  onClick={() => fecharOuReabrir(false)}
                  disabled={fechando}
                >
                  {fechando && <Spinner size={12} />} Fechar chamado
                </Button>
                <Button onClick={responder} disabled={respondendo || resposta.trim().length === 0}>
                  {respondendo && <Spinner size={12} />} Responder
                </Button>
              </div>
            </div>
          )}

          {thread?.status === 'closed' && thread?.mensagens && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[var(--text-secondary)]">
                Este chamado está fechado.
              </span>
              <Button variant="outline" onClick={() => fecharOuReabrir(true)} disabled={fechando}>
                {fechando && <Spinner size={12} />} Reabrir
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={abrindo} onOpenChange={setAbrindo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo chamado</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Field label="Assunto" required>
              <Input
                value={assunto}
                maxLength={200}
                onChange={(e) => setAssunto(e.target.value)}
                placeholder="Resuma o problema em uma linha"
              />
            </Field>
            <Field label="Mensagem" required>
              <Textarea
                value={mensagem}
                rows={6}
                onChange={(e) => setMensagem(e.target.value)}
                placeholder="Descreva o que aconteceu, com o máximo de detalhes que puder."
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAbrindo(false)}>
              Cancelar
            </Button>
            <Button
              onClick={abrirChamado}
              disabled={enviando || assunto.trim().length === 0 || mensagem.trim().length === 0}
            >
              {enviando && <Spinner size={12} />} Abrir chamado
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
