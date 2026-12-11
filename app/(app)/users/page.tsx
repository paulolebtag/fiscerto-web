'use client'

import { useEffect, useState } from 'react'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/lib/api'
import { TenantUser, MasterUser } from '@/lib/types'
import { toast } from 'sonner'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip } from '@/components/ui/tooltip'
import { Spinner } from '@/components/ui/spinner'
import { Icon } from '@/components/ui/icon'
import { PageHeader } from '@/components/ui/page-header'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Pagination } from '@/components/ui/pagination'

/** Teto padrão da casa: nenhuma listagem devolve tudo. O flow também recusa acima de 200. */
const DEFAULT_PAGE_SIZE = 50
const PAGE_SIZE_OPTIONS = [20, 50, 100, 200]

function getInitials(name: string) {
  return name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()
}

export default function UsersPage() {
  const { user } = useAuth()
  const { selectedTenant } = useTenant()
  const [users, setUsers] = useState<TenantUser[]>([])
  const [loading, setLoading] = useState(true)
  const [inviteUrl, setInviteUrl] = useState<string | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('users')
  const [search, setSearch] = useState('')

  const isAdmin = selectedTenant?.tenant_user_role === 'admin'
  const isAgentsAdmin = selectedTenant?.tenant_user_role === 'agents_admin'
  const isMasterAdmin = !!user?.user_is_master_admin
  const isMaster = !!(user?.user_is_master_admin && selectedTenant?.tenant_is_master)
  const canManageUsers = isAdmin || isAgentsAdmin || isMasterAdmin

  // Master users state — paginação e busca SERVER-SIDE (o endpoint devolvia a tabela inteira).
  const [masters, setMasters] = useState<MasterUser[]>([])
  const [mastersLoading, setMastersLoading] = useState(false)
  const [toggling, setToggling] = useState<number | null>(null)
  const [masterPage, setMasterPage] = useState(1)
  const [masterPageSize, setMasterPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [masterTotal, setMasterTotal] = useState(0)
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [mastersRefreshKey, setMastersRefreshKey] = useState(0)

  useEffect(() => {
    if (!selectedTenant) return
    setLoading(true)
    api.get<{ users: TenantUser[] }>(`/users-list?tenant_id=${selectedTenant.tenant_id}`)
      .then(r => setUsers(r.users))
      .catch(() => toast.error('Erro ao carregar usuários'))
      .finally(() => setLoading(false))
  }, [selectedTenant])

  // A busca da aba "Usuários master" roda no SERVIDOR — debounce p/ não disparar por tecla.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])

  // Termo novo → volta pra primeira página, senão sobra uma página que o resultado não tem.
  useEffect(() => { setMasterPage(1) }, [debouncedSearch])

  useEffect(() => {
    if (!isMaster) return
    let cancelado = false
    setMastersLoading(true)
    const params = new URLSearchParams({
      page: String(masterPage), page_size: String(masterPageSize),
    })
    if (debouncedSearch) params.set('search', debouncedSearch)
    api.get<{ users: MasterUser[]; total: number }>(`/master-users?${params.toString()}`)
      .then(r => {
        if (cancelado) return
        setMasters(r.users || [])
        setMasterTotal(r.total ?? 0)
      })
      .catch(() => { if (!cancelado) toast.error('Erro ao carregar usuários master') })
      .finally(() => { if (!cancelado) setMastersLoading(false) })
    return () => { cancelado = true }
  }, [isMaster, masterPage, masterPageSize, debouncedSearch, mastersRefreshKey])

  /** Recarrega a página atual dos masters (após conceder/revogar), sem perder busca nem página. */
  const loadMasters = () => setMastersRefreshKey(k => k + 1)

  const masterTotalPages = Math.max(1, Math.ceil(masterTotal / masterPageSize))
  const masterCurrentPage = Math.min(masterPage, masterTotalPages)
  useEffect(() => {
    if (masterPage > masterTotalPages) setMasterPage(masterTotalPages)
  }, [masterTotalPages, masterPage])

  const toggleMaster = async (u: MasterUser) => {
    setToggling(u.user_id)
    try {
      await api.post('/master-users', { user_id: u.user_id, is_master: !u.user_is_master_admin })
      toast.success(u.user_is_master_admin ? 'Acesso master revogado' : 'Acesso master concedido')
      loadMasters()
    } catch {
      toast.error('Erro ao alterar permissão')
    } finally {
      setToggling(null)
    }
  }

  const changeRole = async (userId: number, role: string) => {
    try {
      await api.post('/users-update-role', { user_id: userId, tenant_id: selectedTenant?.tenant_id, role })
      setUsers(us => us.map(x => x.user_id === userId ? { ...x, tenant_user_role: role as 'admin' | 'normal' | 'agents_admin' } : x))
      toast.success('Permissão atualizada')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar permissão')
    }
  }

  const removeUser = async (userId: number) => {
    try {
      await api.post('/users-remove', { user_id: userId, tenant_id: selectedTenant?.tenant_id })
      setUsers(prev => prev.filter(u => u.user_id !== userId))
      toast.success('Usuário removido do tenant')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao remover usuário')
    }
  }

  const generateInvite = async () => {
    try {
      const res = await api.post<{ invite_url: string }>('/invites-generate', { tenant_id: selectedTenant?.tenant_id })
      setInviteUrl(res.invite_url)
      setInviteOpen(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar convite')
    }
  }

  const filteredUsers = users.filter(u =>
    !search ||
    u.user_name.toLowerCase().includes(search.toLowerCase()) ||
    u.user_email.toLowerCase().includes(search.toLowerCase())
  )

  // Os masters NÃO são filtrados aqui: quem busca é o servidor (`?search=`). Filtrar a página
  // carregada daria um resultado plausível e errado — o usuário procurado pode estar na página
  // 3 e a tela diria "nenhum resultado".

  const userColumns: DataTableColumn<TenantUser>[] = [
    {
      key: 'name',
      header: 'Usuário',
      sortValue: (r) => r.user_name,
      cell: (r) => (
        <div className="flex items-center gap-2.5">
          <Avatar size="sm">
            <AvatarImage src={r.user_avatar_url || ''} alt={r.user_name} />
            <AvatarFallback>{getInitials(r.user_name)}</AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col">
            <span className="flex items-center gap-2 truncate font-medium text-foreground">
              {r.user_name}
              {r.user_id === user?.user_id && (
                <Badge variant="neutral">Você</Badge>
              )}
            </span>
            <span className="truncate text-[11.5px] text-[var(--text-tertiary)]">
              {r.user_email}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'verified',
      header: 'Email',
      width: 160,
      cell: (r) =>
        r.user_email_verified ? (
          <Badge variant="success">
            <Icon name="checkCircle" size={10} />
            Verificado
          </Badge>
        ) : (
          <Badge variant="warning">
            <Icon name="alertTriangle" size={10} />
            Não verificado
          </Badge>
        ),
    },
    {
      key: 'role',
      header: 'Permissão',
      sortValue: (r) => r.tenant_user_role,
      width: 160,
      cell: (r) => {
        const canEdit = canManageUsers && (r.user_id !== user?.user_id || isMasterAdmin)
        if (!canEdit) {
          return (
            <Badge variant={r.tenant_user_role === 'admin' ? 'primary' : 'neutral'}>
              {r.tenant_user_role === 'admin' ? 'Admin' : 'Normal'}
            </Badge>
          )
        }
        return (
          <Select value={r.tenant_user_role} onValueChange={(v) => changeRole(r.user_id, v)}>
            <SelectTrigger size="sm" className="h-7 w-[120px] text-[12px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(isAdmin || isMasterAdmin) && <SelectItem value="admin">Admin</SelectItem>}
              <SelectItem value="normal">Normal</SelectItem>
            </SelectContent>
          </Select>
        )
      },
    },
    ...(canManageUsers
      ? [
          {
            key: 'actions',
            header: 'Ações',
            sticky: 'right' as const,
            width: 80,
            align: 'right' as const,
            cell: (r: TenantUser) =>
              r.user_id === user?.user_id ? (
                <span className="text-[var(--text-tertiary)]">—</span>
              ) : (
                <AlertDialog>
                  <Tooltip content="Remover do tenant">
                    <AlertDialogTrigger asChild>
                      <Button size="icon-xs" variant="ghost">
                        <Icon
                          name="trash"
                          size={12}
                          className="text-[var(--danger-600)]"
                        />
                      </Button>
                    </AlertDialogTrigger>
                  </Tooltip>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Remover usuário</AlertDialogTitle>
                      <AlertDialogDescription>
                        Remover <strong className="text-foreground">{r.user_name}</strong> do tenant?
                        O usuário perderá o acesso até receber um novo convite.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        variant="destructive"
                        onClick={() => removeUser(r.user_id)}
                      >
                        Remover
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ),
          } as DataTableColumn<TenantUser>,
        ]
      : []),
  ]

  const masterColumns: DataTableColumn<MasterUser>[] = [
    {
      key: 'name',
      header: 'Usuário',
      sortValue: (r) => r.user_name,
      cell: (r) => (
        <div className="flex items-center gap-2.5">
          <Avatar size="sm">
            <AvatarImage src={r.user_avatar_url || ''} alt={r.user_name} />
            <AvatarFallback>{getInitials(r.user_name)}</AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium text-foreground">{r.user_name}</span>
            <span className="truncate text-[11.5px] text-[var(--text-tertiary)]">
              {r.user_email}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: 140,
      cell: () => (
        <Badge variant="primary">
          <Icon name="shield" size={10} />
          Master
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      sticky: 'right' as const,
      width: 80,
      align: 'right' as const,
      cell: (r) => (
        <Tooltip
          content={
            r.user_id === user?.user_id
              ? 'Não é possível revogar seu próprio acesso'
              : 'Revogar acesso master'
          }
        >
          <Button
            size="icon-xs"
            variant="ghost"
            disabled={toggling === r.user_id || r.user_id === user?.user_id}
            onClick={() => toggleMaster(r)}
          >
            {toggling === r.user_id ? (
              <Spinner size={12} />
            ) : (
              <Icon
                name="shield"
                size={12}
                className="text-[var(--danger-600)]"
              />
            )}
          </Button>
        </Tooltip>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title="Usuários"
        description="Pessoas com acesso a este tenant."
        actions={
          activeTab === 'users' && canManageUsers ? (
            <Button size="sm" onClick={generateInvite}>
              <Icon name="user" size={12} />
              Convidar usuário
            </Button>
          ) : undefined
        }
      />

      <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setSearch('') }}>
        <TabsList variant="line" className="mb-4">
          <TabsTrigger value="users">Usuários</TabsTrigger>
          {isMaster && <TabsTrigger value="master">Master</TabsTrigger>}
        </TabsList>

        <TabsContent value="users">
          <DataTable
            data={filteredUsers}
            columns={userColumns}
            rowKey={(r) => r.user_id}
            loading={loading}
            pageSize={20}
            toolbarLeft={
              <Input
                placeholder="Buscar por nome ou email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-7 max-w-80 text-[12px]"
              />
            }
          />
        </TabsContent>

        {isMaster && (
          <TabsContent value="master">
            <p className="mb-3 text-[12.5px] text-[var(--text-tertiary)]">
              Usuários com acesso de administrador master ao sistema.
            </p>
            {/* Sem `pageSize`: quem pagina é o servidor. Ligar os dois mostraria "1 de 1"
                sobre uma página que já é um pedaço do total. */}
            <DataTable
              data={masters}
              columns={masterColumns}
              rowKey={(r) => r.user_id}
              loading={mastersLoading}
              toolbarLeft={
                <Input
                  placeholder="Buscar por nome ou email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-7 max-w-80 text-[12px]"
                />
              }
            />
            {masterTotal > 0 && !mastersLoading && (
              <Pagination
                className="mt-2"
                page={masterCurrentPage}
                pageSize={masterPageSize}
                total={masterTotal}
                pageSizeOptions={PAGE_SIZE_OPTIONS}
                onPageChange={setMasterPage}
                onPageSizeChange={(s) => { setMasterPageSize(s); setMasterPage(1) }}
              />
            )}
          </TabsContent>
        )}
      </Tabs>

      {/* Invite dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Convidar usuário</DialogTitle>
            <DialogDescription>
              Compartilhe este link para que a pessoa crie uma conta e seja vinculada a este tenant.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 py-2">
            <Input value={inviteUrl || ''} readOnly className="hf-mono text-[11.5px]" />
            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(inviteUrl || '')
                toast.success('Copiado!')
              }}
            >
              Copiar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
