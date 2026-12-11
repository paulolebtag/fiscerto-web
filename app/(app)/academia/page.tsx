'use client'

/**
 * P6.3 — Academia.  (E6: editar / inativar / excluir módulos e aulas)
 *
 * Quem vê quais aulas é decidido no BACKEND (mesma regra dos avisos: conteúdo do Hubfiscal,
 * do próprio escritório, ou herdado do pai). O progresso é por PESSOA e só anda para frente —
 * reabrir uma aula concluída não a desmarca.
 *
 * O vídeo NÃO é hospedado aqui: o banco guarda a URL do provedor e a tela embute o player.
 * `urlDeEmbed` é a última barreira antes do `<iframe src>`.
 *
 * E6: módulo/aula com `pode_editar` (o backend marca a posse) ganham um menu de ações —
 * Editar, Inativar/Ativar, Excluir. O menu usa `stopPropagation` para não abrir o player ao
 * clicar. Excluir módulo leva as aulas dele junto (o backend faz a cascata explícita). Nenhuma
 * ação confia no id do corpo: o SQL só mexe no que é do tenant do token.
 */

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
import { urlDeEmbed, duracaoLegivel } from '@/lib/video-embed'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Progress } from '@/components/ui/progress'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PageHeader } from '@/components/ui/page-header'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Icon } from '@/components/ui/icon'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useConfirm } from '@/components/ui/use-confirm'

interface Aula {
  video_id: string
  title: string
  description: string | null
  provider: string
  url: string
  duration_s: number | null
  concluido: boolean
  segundos: number
  publicado: boolean
  pode_editar?: boolean
}

interface Modulo {
  module_id: string | null
  module_title: string
  publicado: boolean
  pode_editar?: boolean
  videos: Aula[]
}

interface Resposta {
  modulos: Modulo[]
  total: number
  concluidos: number
}

export default function AcademiaPage() {
  const { selectedTenant } = useTenant()
  const { user } = useAuth()
  const { confirm, confirmDialog } = useConfirm()
  const [data, setData] = useState<Resposta | null>(null)
  const [loading, setLoading] = useState(true)
  const [aula, setAula] = useState<Aula | null>(null)
  const [marcando, setMarcando] = useState(false)

  // formulários de administração
  const [novoModulo, setNovoModulo] = useState(false)
  const [editModuleId, setEditModuleId] = useState<string | null>(null) // E6: editar módulo
  const [tituloModulo, setTituloModulo] = useState('')
  const [novaAula, setNovaAula] = useState<string | null>(null) // module_id destino (criar ou editar)
  const [editVideoId, setEditVideoId] = useState<string | null>(null) // E6: editar aula
  const [tituloAula, setTituloAula] = useState('')
  const [descAula, setDescAula] = useState('')
  const [urlAula, setUrlAula] = useState('')
  // rascunho: prepara sem soltar. Só quem administra enxerga o que está em rascunho.
  const [publicarAula, setPublicarAula] = useState(true)
  const [publicarModulo, setPublicarModulo] = useState(true)
  const [salvando, setSalvando] = useState(false)

  const isMasterAdmin = !!(user?.user_is_master_admin && selectedTenant?.tenant_is_master)
  // Publicar curso é do master ou de um ESCRITÓRIO (tenant que atende clientes). Cliente final
  // não cria curso: o conteúdo só seria visto por ele mesmo. Esconder aqui é conveniência —
  // o portão de verdade está no SQL.
  const isAdminEscritorio =
    selectedTenant?.tenant_user_role === 'admin' && !!selectedTenant?.tenant_can_have_children
  const podeAdministrar = isMasterAdmin || isAdminEscritorio

  const carregar = useCallback(() => {
    if (!selectedTenant) return
    setLoading(true)
    api
      .post<Resposta>('/academy/list', { tenant_id: selectedTenant.tenant_id })
      .then(setData)
      .catch(() => toast.error('Erro ao carregar a academia'))
      .finally(() => setLoading(false))
  }, [selectedTenant])

  useEffect(carregar, [carregar])

  const marcarConcluida = async (v: Aula) => {
    if (!selectedTenant) return
    setMarcando(true)
    try {
      const r = await api.post<{ ok: boolean }>('/academy/progress', {
        tenant_id: selectedTenant.tenant_id,
        video_id: v.video_id,
        concluido: true,
        segundos: v.duration_s ?? 0,
      })
      if (!r.ok) {
        toast.error('Não foi possível marcar a aula')
        return
      }
      toast.success('Aula concluída')
      setAula(null)
      carregar()
    } catch {
      toast.error('Erro ao marcar a aula')
    } finally {
      setMarcando(false)
    }
  }

  // -------------------------------------------------------------- MÓDULOS
  const abrirNovoModulo = () => {
    setEditModuleId(null)
    setTituloModulo('')
    setPublicarModulo(true)
    setNovoModulo(true)
  }

  const abrirEditarModulo = (m: Modulo) => {
    if (!m.module_id) return
    setEditModuleId(m.module_id)
    setTituloModulo(m.module_title)
    setPublicarModulo(m.publicado)
    setNovoModulo(true)
  }

  const salvarModulo = async () => {
    if (!selectedTenant) return
    setSalvando(true)
    try {
      const r = await api.post<{ ok: boolean }>('/academy/module-upsert', {
        tenant_id: selectedTenant.tenant_id,
        module_id: editModuleId ?? undefined, // E6: com id o backend edita (portão de posse)
        title: tituloModulo,
        publicado: publicarModulo,
        // escritório publica na própria árvore; o master decide (aqui, sempre a dele)
        escopo: isMasterAdmin ? '' : 'tenant',
      })
      if (!r.ok) {
        toast.error(editModuleId ? 'Não foi possível salvar o módulo' : 'Não foi possível criar o módulo')
        return
      }
      toast.success(editModuleId ? 'Módulo atualizado' : 'Módulo criado')
      setNovoModulo(false)
      setEditModuleId(null)
      setTituloModulo('')
      setPublicarModulo(true)
      carregar()
    } catch {
      toast.error('Erro ao salvar o módulo')
    } finally {
      setSalvando(false)
    }
  }

  const alternarModulo = async (m: Modulo) => {
    if (!selectedTenant || !m.module_id) return
    const publicar = !m.publicado
    try {
      const r = await api.post<{ ok: boolean }>('/academy/module-upsert', {
        tenant_id: selectedTenant.tenant_id,
        module_id: m.module_id,
        title: m.module_title,
        publicado: publicar,
        escopo: isMasterAdmin ? '' : 'tenant',
      })
      if (!r.ok) {
        toast.error('Não foi possível alterar o módulo')
        return
      }
      toast.success(publicar ? 'Módulo ativado' : 'Módulo inativado')
      carregar()
    } catch {
      toast.error('Erro ao alterar o módulo')
    }
  }

  const excluirModulo = async (m: Modulo) => {
    if (!selectedTenant || !m.module_id) return
    const n = m.videos.length
    const ok = await confirm({
      title: 'Excluir módulo',
      description:
        n > 0
          ? `Excluir o módulo «${m.module_title}» e as ${n} aula(s) dele? Esta ação não pode ser desfeita.`
          : `Excluir o módulo «${m.module_title}»? Esta ação não pode ser desfeita.`,
      confirmText: 'Excluir',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      const r = await api.post<{ ok: boolean; aulas_excluidas?: number }>('/academy/module-delete', {
        tenant_id: selectedTenant.tenant_id,
        module_id: m.module_id,
      })
      if (!r.ok) {
        toast.error('Não foi possível excluir o módulo')
        return
      }
      toast.success('Módulo excluído')
      carregar()
    } catch {
      toast.error('Erro ao excluir o módulo')
    }
  }

  // -------------------------------------------------------------- AULAS
  const abrirNovaAula = (moduleId: string) => {
    setNovaAula(moduleId)
    setEditVideoId(null)
    setTituloAula('')
    setDescAula('')
    setUrlAula('')
    setPublicarAula(true)
  }

  const abrirEditarAula = (moduleId: string, v: Aula) => {
    setNovaAula(moduleId)
    setEditVideoId(v.video_id)
    setTituloAula(v.title)
    setDescAula(v.description ?? '')
    setUrlAula(v.url)
    setPublicarAula(v.publicado)
  }

  const salvarAula = async () => {
    if (!selectedTenant || !novaAula) return
    // avisa ANTES de gravar: uma URL que não embute vira uma aula que ninguém assiste
    if (!urlDeEmbed(urlAula)) {
      toast.error('Cole um link do YouTube ou do Vimeo (ex.: youtube.com/watch?v=...)')
      return
    }
    setSalvando(true)
    try {
      const r = await api.post<{ ok: boolean }>('/academy/video-upsert', {
        tenant_id: selectedTenant.tenant_id,
        module_id: novaAula,
        video_id: editVideoId ?? undefined, // E6: com id o backend edita
        title: tituloAula,
        description: descAula,
        url: urlAula,
        provider: urlAula.includes('vimeo') ? 'vimeo' : 'youtube',
        publicado: publicarAula,
      })
      if (!r.ok) {
        toast.error(editVideoId ? 'Não foi possível salvar a aula' : 'Não foi possível criar a aula')
        return
      }
      toast.success(editVideoId ? 'Aula atualizada' : 'Aula adicionada')
      setNovaAula(null)
      setEditVideoId(null)
      setTituloAula('')
      setDescAula('')
      setUrlAula('')
      setPublicarAula(true)
      carregar()
    } catch {
      toast.error('Erro ao salvar a aula')
    } finally {
      setSalvando(false)
    }
  }

  const alternarAula = async (moduleId: string, v: Aula) => {
    if (!selectedTenant) return
    const publicar = !v.publicado
    try {
      const r = await api.post<{ ok: boolean }>('/academy/video-upsert', {
        tenant_id: selectedTenant.tenant_id,
        module_id: moduleId,
        video_id: v.video_id,
        title: v.title,
        description: v.description ?? '',
        url: v.url,
        provider: v.provider || (v.url.includes('vimeo') ? 'vimeo' : 'youtube'),
        publicado: publicar,
      })
      if (!r.ok) {
        toast.error('Não foi possível alterar a aula')
        return
      }
      toast.success(publicar ? 'Aula ativada' : 'Aula inativada')
      carregar()
    } catch {
      toast.error('Erro ao alterar a aula')
    }
  }

  const excluirAula = async (v: Aula) => {
    if (!selectedTenant) return
    const ok = await confirm({
      title: 'Excluir aula',
      description: `Excluir a aula «${v.title}»? Esta ação não pode ser desfeita.`,
      confirmText: 'Excluir',
      variant: 'destructive',
    })
    if (!ok) return
    try {
      const r = await api.post<{ ok: boolean }>('/academy/video-delete', {
        tenant_id: selectedTenant.tenant_id,
        video_id: v.video_id,
      })
      if (!r.ok) {
        toast.error('Não foi possível excluir a aula')
        return
      }
      toast.success('Aula excluída')
      carregar()
    } catch {
      toast.error('Erro ao excluir a aula')
    }
  }

  const pct = data && data.total > 0 ? Math.round((data.concluidos / data.total) * 100) : 0
  const embed = urlDeEmbed(aula?.url)

  return (
    <>
      <PageHeader
        title="Academia"
        description="Aulas do Fiscerto e do seu escritório."
        actions={
          podeAdministrar ? (
            <Button onClick={abrirNovoModulo}>
              <Icon name="plus" size={12} /> Novo módulo
            </Button>
          ) : undefined
        }
      />

      {!loading && data && data.total > 0 && (
        <div className="mb-4 flex items-center gap-3">
          <Progress value={pct} tone="success" className="max-w-xs" />
          <span className="hf-tabular text-xs text-[var(--text-secondary)]">
            {data.concluidos} de {data.total} aulas
          </span>
        </div>
      )}

      {loading && (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      )}

      {!loading && data && data.modulos.length === 0 && (
        <EmptyState
          icon={<Icon name="layers" size={20} />}
          title="Nenhuma aula por aqui ainda"
          description={
            podeAdministrar
              ? 'Crie um módulo e adicione a primeira aula.'
              : 'Quando houver conteúdo novo, ele aparece nesta tela.'
          }
        />
      )}

      {!loading &&
        data?.modulos.map((m) => (
          <div key={m.module_id ?? 'sem-modulo'} className="mb-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                {m.module_title}
                {!m.publicado && <Badge variant="warning">Rascunho</Badge>}
              </h2>
              {podeAdministrar && m.module_id && (
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={() => abrirNovaAula(m.module_id!)}>
                    <Icon name="plus" size={12} /> Aula
                  </Button>
                  {m.pode_editar && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label="Ações do módulo">
                          <Icon name="moreV" size={14} />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => abrirEditarModulo(m)}>
                          <Icon name="edit" size={12} /> Editar
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => alternarModulo(m)}>
                          <Icon name={m.publicado ? 'eyeOff' : 'eye'} size={12} />{' '}
                          {m.publicado ? 'Inativar' : 'Ativar'}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onClick={() => excluirModulo(m)}>
                          <Icon name="trash" size={12} /> Excluir
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2">
              {m.videos.length === 0 && (
                <p className="text-xs text-[var(--text-secondary)]">
                  {podeAdministrar
                    ? 'Nenhuma aula ainda — use o botão "Aula" para adicionar a primeira.'
                    : 'Nenhuma aula neste módulo ainda.'}
                </p>
              )}
              {m.videos.map((v) => (
                <Card
                  key={v.video_id}
                  className="cursor-pointer transition-colors hover:border-[var(--primary-600)]"
                  onClick={() => setAula(v)}
                >
                  <CardContent className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{v.title}</span>
                        {!v.publicado && <Badge variant="warning">Rascunho</Badge>}
                        {v.concluido && <Badge variant="success">Concluída</Badge>}
                      </div>
                      {v.description && (
                        <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                          {v.description}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="hf-tabular text-xs text-[var(--text-secondary)]">
                        {duracaoLegivel(v.duration_s)}
                      </span>
                      {/* stopPropagation: clicar no menu não pode abrir o player da aula */}
                      {podeAdministrar && v.pode_editar && m.module_id && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Ações da aula"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Icon name="moreV" size={14} />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenuItem onClick={() => abrirEditarAula(m.module_id!, v)}>
                              <Icon name="edit" size={12} /> Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => alternarAula(m.module_id!, v)}>
                              <Icon name={v.publicado ? 'eyeOff' : 'eye'} size={12} />{' '}
                              {v.publicado ? 'Inativar' : 'Ativar'}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onClick={() => excluirAula(v)}>
                              <Icon name="trash" size={12} /> Excluir
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ))}

      {/* player */}
      <Dialog open={aula !== null} onOpenChange={(v) => !v && setAula(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{aula?.title}</DialogTitle>
          </DialogHeader>

          {embed ? (
            <div className="aspect-video w-full overflow-hidden rounded-[var(--radius-md)]">
              <iframe
                src={embed}
                title={aula?.title ?? 'Aula'}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            // link de provedor desconhecido não é embutido: vira link, nunca iframe
            <p className="text-sm text-[var(--text-secondary)]">
              Não foi possível exibir o vídeo aqui.{' '}
              {aula?.url && (
                <a
                  href={aula.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Abrir no site do provedor
                </a>
              )}
            </p>
          )}

          {aula?.description && <p className="text-sm">{aula.description}</p>}

          <DialogFooter>
            {aula?.concluido ? (
              <Badge variant="success">Você já concluiu esta aula</Badge>
            ) : (
              <Button onClick={() => aula && marcarConcluida(aula)} disabled={marcando}>
                {marcando && <Spinner size={12} />} Marcar como concluída
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* novo / editar módulo */}
      <Dialog
        open={novoModulo}
        onOpenChange={(o) => {
          setNovoModulo(o)
          if (!o) setEditModuleId(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editModuleId ? 'Editar módulo' : 'Novo módulo'}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Field label="Nome do módulo" required>
              <Input
                value={tituloModulo}
                maxLength={150}
                onChange={(e) => setTituloModulo(e.target.value)}
                placeholder="Ex.: Primeiros passos"
              />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={!publicarModulo}
                onCheckedChange={(v) => setPublicarModulo(v !== true)}
              />
              Salvar como rascunho (só você enxerga até publicar)
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNovoModulo(false)}>
              Cancelar
            </Button>
            <Button onClick={salvarModulo} disabled={salvando || tituloModulo.trim().length === 0}>
              {salvando && <Spinner size={12} />} {editModuleId ? 'Salvar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* nova / editar aula */}
      <Dialog
        open={novaAula !== null}
        onOpenChange={(o) => {
          if (!o) {
            setNovaAula(null)
            setEditVideoId(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editVideoId ? 'Editar aula' : 'Nova aula'}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Field label="Título" required>
              <Input
                value={tituloAula}
                maxLength={200}
                onChange={(e) => setTituloAula(e.target.value)}
              />
            </Field>
            <Field label="Link do vídeo" required hint="YouTube ou Vimeo">
              <Input
                value={urlAula}
                onChange={(e) => setUrlAula(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
              />
            </Field>
            <Field label="Descrição">
              <Textarea value={descAula} rows={3} onChange={(e) => setDescAula(e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={!publicarAula}
                onCheckedChange={(v) => setPublicarAula(v !== true)}
              />
              Salvar como rascunho (só você enxerga até publicar)
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNovaAula(null)}>
              Cancelar
            </Button>
            <Button
              onClick={salvarAula}
              disabled={salvando || tituloAula.trim().length === 0 || urlAula.trim().length === 0}
            >
              {salvando && <Spinner size={12} />} {editVideoId ? 'Salvar' : 'Adicionar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </>
  )
}
