'use client'

/**
 * P6.2 — Avisos / comunicados.  (E6: editar / despublicar / excluir)
 *
 * Quem vê o quê é decidido no BACKEND (flow `API-News-List`), nunca aqui: aviso do master pode
 * ser para todos ou só para tenants pais, e aviso de um pai alcança os filhos dele. Esta tela
 * só desenha o que voltou — se a regra viesse para cá, cada cliente veria o que o navegador
 * dele resolvesse mostrar.
 *
 * E6: o card de quem PODE administrar (o backend marca `pode_editar` por aviso) ganha um menu
 * de ações — Editar, Despublicar/Publicar, Excluir. Nenhuma dessas ações confia no `news_id`
 * do corpo: o SQL só mexe no que é do tenant do token (portão de posse). Esconder o menu aqui é
 * conveniência; a decisão está no backend.
 */

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
import { usePendencias } from '@/contexts/PendenciasContext'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Spinner } from '@/components/ui/spinner'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { PageHeader } from '@/components/ui/page-header'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Icon } from '@/components/ui/icon'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useConfirm } from '@/components/ui/use-confirm'
import {
  AVISO_CORES,
  AVISO_COR_PADRAO,
  normalizarCor,
  corSoft,
  corSwatch,
  corLabel,
  type AvisoCor,
} from '@/lib/aviso-cores'

interface NewsItem {
  news_id: string
  news_title: string
  news_body: string
  news_pinned: boolean
  news_published_at: string | null
  news_tenant_id: number | null
  news_audience: string
  news_color?: string | null
  news_is_published: boolean
  pode_editar?: boolean
  lido: boolean
}

interface NewsResponse {
  news: NewsItem[]
  unread: number
  total: number
}

function formatarData(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function NoticiasPage() {
  const { selectedTenant } = useTenant()
  const { user } = useAuth()
  const { recarregarAvisos, zerarAvisos } = usePendencias()
  const { confirm, confirmDialog } = useConfirm()
  const [data, setData] = useState<NewsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [dialogAberto, setDialogAberto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  // E6: null = criando; string = editando este news_id
  const [editId, setEditId] = useState<string | null>(null)
  const [titulo, setTitulo] = useState('')
  const [corpo, setCorpo] = useState('')
  const [fixado, setFixado] = useState(false)
  const [cor, setCor] = useState<AvisoCor>(AVISO_COR_PADRAO)
  const [soPais, setSoPais] = useState(false)
  // O tenant master também é um escritório com clientes. Sem esta escolha, ele só conseguia
  // falar com a base inteira — nunca só com os próprios clientes.
  const [alcance, setAlcance] = useState<'global' | 'tenant'>('global')

  // Mesma convenção do nav.ts:48 — ser admin master NÃO basta: o tenant selecionado tem de ser
  // o master. Sem isso, publicar de dentro de um escritório virava aviso global para todos
  // (bug real, achado na tela em 2026-08-25). O backend aplica a mesma regra.
  const isMasterAdmin = !!(user?.user_is_master_admin && selectedTenant?.tenant_is_master)
  const isAdmin = selectedTenant?.tenant_user_role === 'admin'
  // Quem publica: o master (aviso global) ou o dono do escritório (aviso da árvore dele).
  // O botão some para os demais — mas quem manda é o backend: ele força o tenant a partir do
  // token, então esconder aqui é conveniência, não segurança.
  const podePublicar = isMasterAdmin || isAdmin

  const carregar = useCallback(() => {
    if (!selectedTenant) return
    setLoading(true)
    api
      .post<NewsResponse>('/news/list', { tenant_id: selectedTenant.tenant_id })
      .then((d) => {
        setData(d)
        // E14: abrir a tela de Avisos = ler. Se há não-lidos, marca no backend (por pessoa),
        // zera o badge do menu na hora (otimista) e reconfirma a contagem. Falha é silenciosa:
        // um badge que não zera não pode virar toast de erro.
        if ((d?.unread ?? 0) > 0) {
          api
            .post('/news/read-all', { tenant_id: selectedTenant.tenant_id })
            .then(() => {
              zerarAvisos()
              recarregarAvisos()
            })
            .catch(() => {})
        }
      })
      .catch(() => toast.error('Erro ao carregar os avisos'))
      .finally(() => setLoading(false))
  }, [selectedTenant, zerarAvisos, recarregarAvisos])

  useEffect(carregar, [carregar])

  const limparForm = () => {
    setEditId(null)
    setTitulo('')
    setCorpo('')
    setFixado(false)
    setCor(AVISO_COR_PADRAO)
    setSoPais(false)
    setAlcance('global')
  }

  const abrirNovo = () => {
    limparForm()
    setDialogAberto(true)
  }

  const abrirEdicao = (n: NewsItem) => {
    setEditId(n.news_id)
    setTitulo(n.news_title)
    setCorpo(n.news_body)
    setFixado(n.news_pinned)
    setCor(normalizarCor(n.news_color))
    // reconstrói o alcance a partir do aviso: global (tenant NULL) x da minha árvore (tenant setado)
    setAlcance(n.news_tenant_id === null ? 'global' : 'tenant')
    setSoPais(n.news_tenant_id === null && n.news_audience === 'parents_only')
    setDialogAberto(true)
  }

  const salvar = async () => {
    if (!selectedTenant) return
    setEnviando(true)
    try {
      const editando = data?.news.find((n) => n.news_id === editId)
      const r = await api.post<{ ok: boolean; message?: string }>('/news/upsert', {
        tenant_id: selectedTenant.tenant_id,
        // E6: com news_id o backend edita (portão de posse); sem ele, cria
        news_id: editId ?? undefined,
        title: titulo,
        body: corpo,
        pinned: fixado,
        color: cor,
        // ao editar, preserva o estado de publicação; ao criar, já publica
        published: editId ? (editando?.news_is_published ?? true) : true,
        // só o master escolhe público; para os demais o backend força 'all' de qualquer jeito
        audience: isMasterAdmin && alcance === 'global' && soPais ? 'parents_only' : 'all',
        // só o master pode pedir 'tenant'; para os demais o backend ignora
        escopo: isMasterAdmin && alcance === 'tenant' ? 'tenant' : '',
      })
      if (!r.ok) {
        toast.error(r.message ?? 'Não foi possível salvar')
        return
      }
      toast.success(editId ? 'Aviso atualizado' : 'Aviso publicado')
      setDialogAberto(false)
      limparForm()
      carregar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao salvar')
    } finally {
      setEnviando(false)
    }
  }

  // Despublicar / publicar = reusa o upsert com o mesmo conteúdo, mudando só `published`.
  const alternarPublicacao = async (n: NewsItem) => {
    if (!selectedTenant) return
    const publicar = !n.news_is_published
    try {
      const r = await api.post<{ ok: boolean; message?: string }>('/news/upsert', {
        tenant_id: selectedTenant.tenant_id,
        news_id: n.news_id,
        title: n.news_title,
        body: n.news_body,
        pinned: n.news_pinned,
        color: normalizarCor(n.news_color),
        published: publicar,
        audience: n.news_audience === 'parents_only' ? 'parents_only' : 'all',
        escopo: n.news_tenant_id !== null ? 'tenant' : '',
      })
      if (!r.ok) {
        toast.error(r.message ?? 'Não foi possível alterar o aviso')
        return
      }
      toast.success(publicar ? 'Aviso publicado' : 'Aviso despublicado')
      carregar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao alterar o aviso')
    }
  }

  const excluir = async (n: NewsItem) => {
    if (!selectedTenant) return
    const ok = await confirm({
      title: 'Excluir aviso',
      description: `Excluir o aviso «${n.news_title}»? Esta ação não pode ser desfeita.`,
      confirmText: 'Excluir',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      const r = await api.post<{ ok: boolean; message?: string }>('/news/delete', {
        tenant_id: selectedTenant.tenant_id,
        news_id: n.news_id,
      })
      if (!r.ok) {
        toast.error(r.message ?? 'Não foi possível excluir o aviso')
        return
      }
      toast.success('Aviso excluído')
      carregar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao excluir o aviso')
    }
  }

  return (
    <>
      <PageHeader
        title="Avisos"
        description="Comunicados do Fiscerto e do seu escritório."
        actions={
          podePublicar ? (
            <Button onClick={abrirNovo}>
              <Icon name="plus" size={12} /> Novo aviso
            </Button>
          ) : undefined
        }
      />

      {loading && (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}

      {!loading && data && data.news.length === 0 && (
        <EmptyState
          icon={<Icon name="bell" size={20} />}
          title="Nenhum aviso por aqui"
          description="Quando houver um comunicado novo, ele aparece nesta tela."
        />
      )}

      {!loading && data && data.news.length > 0 && (
        <div className="flex flex-col gap-3">
          {data.news.map((n) => (
            <Card key={n.news_id} style={corSoft(normalizarCor(n.news_color))}>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <CardTitle className="flex items-center gap-2">
                    {n.news_pinned && (
                      <Icon name="bookmark" size={12} aria-label="Fixado" />
                    )}
                    {n.news_title}
                  </CardTitle>
                  <div className="flex shrink-0 items-center gap-2">
                    {/* rascunho/despublicado: só o dono enxerga (backend só devolve os dele) */}
                    {!n.news_is_published && <Badge variant="warning">Não publicado</Badge>}
                    {/* "novo" é por pessoa: o backend calcula olhando quem está logado */}
                    {n.news_is_published && !n.lido && <Badge variant="primary">Novo</Badge>}
                    {n.news_published_at && (
                      <span className="hf-tabular text-xs text-[var(--text-secondary)]">
                        {formatarData(n.news_published_at)}
                      </span>
                    )}
                    {n.pode_editar && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label="Ações do aviso">
                            <Icon name="moreV" size={14} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => abrirEdicao(n)}>
                            <Icon name="edit" size={12} /> Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => alternarPublicacao(n)}>
                            <Icon name={n.news_is_published ? 'eyeOff' : 'eye'} size={12} />{' '}
                            {n.news_is_published ? 'Despublicar' : 'Publicar'}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => excluir(n)}>
                            <Icon name="trash" size={12} /> Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {/* texto puro por enquanto: renderizar HTML/markdown vindo do banco exigiria
                    sanitização, e isso merece decisão própria em vez de sair no improviso */}
                <p className="whitespace-pre-wrap text-sm text-[var(--text-primary)]">
                  {n.news_body}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <Dialog
        open={dialogAberto}
        onOpenChange={(o) => {
          setDialogAberto(o)
          if (!o) limparForm()
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editId ? 'Editar aviso' : 'Novo aviso'}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Field label="Título" required>
              <Input
                value={titulo}
                maxLength={200}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="O que você quer comunicar"
              />
            </Field>
            <Field label="Mensagem" required>
              <Textarea value={corpo} rows={6} onChange={(e) => setCorpo(e.target.value)} />
            </Field>
            <Field label="Cor do aviso">
              <div className="flex flex-wrap items-center gap-2">
                {AVISO_CORES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={corLabel(c)}
                    title={corLabel(c)}
                    onClick={() => setCor(c)}
                    className="h-7 w-7 rounded-full transition-transform hover:scale-110"
                    style={{
                      ...corSwatch(c),
                      outline: cor === c ? '2px solid var(--primary-600)' : 'none',
                      outlineOffset: 2,
                    }}
                  />
                ))}
              </div>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={fixado} onCheckedChange={(v) => setFixado(v === true)} />
              Fixar no topo
            </label>
            {/* Só o master tem essa escolha: aviso de escritório vale para a árvore dele
                inteira, e "só para pais" não significaria nada ali (os filhos não são pais). */}
            {isMasterAdmin && (
              <Field label="Quem recebe">
                <div className="flex flex-col gap-2">
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      className="mt-1"
                      type="radio"
                      checked={alcance === 'global'}
                      onChange={() => setAlcance('global')}
                    />
                    <span>
                      Toda a base do Fiscerto
                      <span className="block text-xs text-[var(--text-secondary)]">
                        Comunicado da plataforma — todos os tenants veem
                      </span>
                    </span>
                  </label>
                  {alcance === 'global' && (
                    <label className="ml-6 flex items-start gap-2 text-sm">
                      <Checkbox checked={soPais} onCheckedChange={(v) => setSoPais(v === true)} />
                      <span>
                        Apenas escritórios
                        <span className="block text-xs text-[var(--text-secondary)]">
                          Só tenants que têm clientes — o cliente final não vê
                        </span>
                      </span>
                    </label>
                  )}
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      className="mt-1"
                      type="radio"
                      checked={alcance === 'tenant'}
                      onChange={() => setAlcance('tenant')}
                    />
                    <span>
                      Somente os meus clientes
                      <span className="block text-xs text-[var(--text-secondary)]">
                        Recado do seu escritório — só você e os clientes vinculados a você
                      </span>
                    </span>
                  </label>
                </div>
              </Field>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogAberto(false)}>
              Cancelar
            </Button>
            <Button
              onClick={salvar}
              disabled={enviando || titulo.trim().length === 0 || corpo.trim().length === 0}
            >
              {enviando && <Spinner size={12} />} {editId ? 'Salvar' : 'Publicar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </>
  )
}
