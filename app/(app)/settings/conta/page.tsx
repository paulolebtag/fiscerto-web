'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { PageHeader } from '@/components/ui/page-header'
import { useConfirm } from '@/components/ui/use-confirm'

export default function SettingsContaPage() {
  const router = useRouter()
  const { logout } = useAuth()
  const { selectedTenant } = useTenant()
  const [exportando, setExportando] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  // L3.2b — a exclusão é real e irreversível; a sessão sozinha não pode bastar. Quem entrou
  // pelo Google não tem senha: nesse caso o backend aceita só a frase (é o direito de excluir).
  const [senha, setSenha] = useState('')
  const [deleting, setDeleting] = useState(false)
  // L3.3b — exclusão granular por categoria (art.18 VI): apaga dados específicos sem apagar a conta.
  const { confirm, confirmDialog } = useConfirm()
  const [apagando, setApagando] = useState<'audits' | 'companies' | null>(null)

  const apagarCategoria = async (cat: 'audits' | 'companies', rotulo: string) => {
    const ok = await confirm({
      title: `Apagar ${rotulo}?`,
      description:
        'Esta ação é IRREVERSÍVEL. Os dados desta categoria são apagados permanentemente. ' +
        'O histórico financeiro (créditos/pagamentos) e o aprendizado de NCM do sistema NÃO são afetados.',
      confirmText: 'Apagar',
      variant: 'destructive',
    })
    if (!ok) return
    setApagando(cat)
    try {
      const r = await api.post<{ success: boolean; deleted: number }>('/dsar/delete', {
        tenant_id: selectedTenant?.tenant_id,
        category: cat,
      })
      toast.success(`Apagado — ${r.deleted} ${cat === 'audits' ? 'auditoria(s)' : 'empresa(s)'}.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível apagar')
    } finally {
      setApagando(null)
    }
  }

  /**
   * L3.3 — o outro lado do mesmo direito (LGPD art. 18): levar os dados embora.
   *
   * O arquivo é montado no BACKEND. Se a tela montasse, ela precisaria buscar cada tabela — e
   * cada busca dessas é uma chance a mais de escapar um dado de outro tenant.
   *
   * Segredo nenhum sai: nem hash de senha, nem token, nem chave de pagamento. Isso não é dado
   * do titular; exportar seria transformar um direito num vazamento.
   */
  const exportar = async () => {
    if (!selectedTenant) return
    setExportando(true)
    try {
      const dados = await api.post<{ ok: boolean; secoes_truncadas?: string[] }>('/dsar/export', {
        tenant_id: selectedTenant.tenant_id,
      })
      if (dados.ok === false) {
        toast.error('Só um administrador da conta pode exportar os dados.')
        return
      }
      const nome = `fiscerto-dados-${selectedTenant.tenant_slug || selectedTenant.tenant_id}.json`
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }),
      )
      const a = document.createElement('a')
      a.href = url
      a.download = nome
      a.click()
      URL.revokeObjectURL(url)

      // O backend diz quais seções bateram no teto. Baixar calado faria a pessoa achar que
      // recebeu tudo — e um arquivo incompleto que se apresenta como completo é pior que recusa.
      const cortadas = dados.secoes_truncadas ?? []
      if (cortadas.length > 0) {
        toast.warning(`Arquivo baixado, mas ${cortadas.join(', ')} passaram do limite e vieram cortadas.`)
      } else {
        toast.success('Arquivo baixado.')
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível exportar')
    } finally {
      setExportando(false)
    }
  }

  const deleteAccount = async () => {
    setDeleting(true)
    try {
      // Envia a confirmação que o usuário digitou: o backend NÃO confia no botão -- ele exige
      // a palavra e só entao chama fn_delete_account (exclusao real, irreversivel).
      await api.post('/auth/delete-account', { confirm: confirmText, password: senha })
      logout()
      router.push('/login')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao apagar conta')
      setDeleting(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Conta"
        description="Ações sobre a sua conta de usuário."
      />

      <Card className="mb-4">
        <CardHeader>
          <CardTitle>Exportar meus dados</CardTitle>
          <CardDescription>
            Baixa um arquivo JSON com o que o Fiscerto guarda sobre esta conta: empresas,
            auditorias, pagamentos, extrato e pessoas com acesso. Não inclui senhas, tokens nem
            chaves de pagamento — isso não é seu dado, é credencial.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={exportar} disabled={exportando}>
            {exportando && <Spinner size={12} />} Baixar meus dados (JSON)
          </Button>
        </CardContent>
      </Card>

      {/* L3.3b — exclusão granular (LGPD art. 18 VI): apagar categorias sem apagar a conta. */}
      <Card className="mb-4 border-[var(--warning-300)]">
        <CardHeader>
          <CardTitle className="text-[var(--warning-700)]">Apagar dados específicos</CardTitle>
          <CardDescription>
            Apaga categorias de dados sem excluir a conta (LGPD art. 18). É irreversível. Não apaga o
            histórico financeiro (créditos e pagamentos, retidos por obrigação legal) nem o aprendizado
            de NCM do sistema.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium">Histórico de auditorias</div>
              <div className="text-[12px] opacity-70">
                Auditorias, itens, validações, revisões e relatórios desta conta.
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={apagando === 'audits'}
              onClick={() => apagarCategoria('audits', 'o histórico de auditorias')}
            >
              {apagando === 'audits' && <Spinner size={12} />} Apagar
            </Button>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium">Empresas cadastradas</div>
              <div className="text-[12px] opacity-70">
                Empresas + downloads, arquivos e status de credenciais. As auditorias ficam (só perdem o
                vínculo com a empresa).
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={apagando === 'companies'}
              onClick={() => apagarCategoria('companies', 'as empresas cadastradas')}
            >
              {apagando === 'companies' && <Spinner size={12} />} Apagar
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-[var(--danger-300)]">
        <CardHeader>
          <CardTitle className="text-[var(--danger-700)]">Apagar conta</CardTitle>
          <CardDescription>
            Esta ação é irreversível. Todos os seus dados serão apagados permanentemente.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field
            label={
              <>
                Digite <span className="hf-mono font-semibold">Quero apagar minha conta</span> para confirmar
              </>
            }
          >
            <Input
              value={confirmText}
              onChange={e => setConfirmText(e.target.value)}
              placeholder="Quero apagar minha conta"
            />
          </Field>
          <Field
            label="Sua senha"
            hint="Confirme com a senha da sua conta. Se você entra pelo Google, deixe em branco."
          >
            <Input
              type="password"
              value={senha}
              autoComplete="current-password"
              onChange={e => setSenha(e.target.value)}
              placeholder="••••••••"
            />
          </Field>
          <Button
            variant="destructive"
            disabled={confirmText !== 'Quero apagar minha conta' || deleting}
            onClick={deleteAccount}
          >
            {deleting && <Spinner size={12} />}
            {deleting ? 'Apagando...' : 'Confirmar exclusão'}
          </Button>
        </CardContent>
      </Card>
      {confirmDialog}
    </div>
  )
}
