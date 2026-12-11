'use client'

import { Badge } from '@/components/ui/badge'
import { Icon } from '@/components/ui/icon'
import { Tooltip } from '@/components/ui/tooltip'
import type { Company } from '@/lib/types'

/**
 * Status das 4 credenciais fiscais que vivem no Desktop local do contador.
 * A web NUNCA guarda os segredos — só exibe "cadastrada / ausente", sincronizado
 * do Desktop (via API de integração → company_local_credentials).
 */
export type LocalCredentialStatus = Pick<
  Company,
  'has_sefaz_usuario' | 'has_sefaz_senha' | 'has_cert_file' | 'has_cert_senha'
>

const ITEMS: { key: keyof LocalCredentialStatus; label: string }[] = [
  { key: 'has_sefaz_usuario', label: 'Usuário SEFAZ' },
  { key: 'has_sefaz_senha', label: 'Senha SEFAZ' },
  { key: 'has_cert_file', label: 'Certificado digital' },
  { key: 'has_cert_senha', label: 'Senha do certificado' },
]

function fmtDateTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/** Bloco completo (diálogo de cadastro/edição): 4 chips rotulados + última sincronização. */
export function CredentialStatusChips({
  status,
  syncedAt,
}: {
  status: LocalCredentialStatus
  syncedAt?: string | null
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {ITEMS.map((it) => {
          const ok = !!status[it.key]
          return (
            <Badge key={it.key} variant={ok ? 'success' : 'danger'}>
              <Icon name={ok ? 'check' : 'x'} size={12} />
              {it.label}
            </Badge>
          )
        })}
      </div>
      <p className="text-[11px] text-[var(--text-tertiary)]">
        {syncedAt
          ? `Última sincronização com o sistema local: ${fmtDateTime(syncedAt)}.`
          : 'Cadastradas e mantidas no sistema local do contador — sincronizadas automaticamente.'}
      </p>
    </div>
  )
}

/** Indicador compacto (lista): "🔑 n/4" com tooltip dos 4 itens. */
export function CredentialStatusSummary({ status }: { status: LocalCredentialStatus }) {
  const count = ITEMS.filter((it) => !!status[it.key]).length
  const total = ITEMS.length
  const variant = count === total ? 'success' : count === 0 ? 'neutral' : 'warning'

  return (
    <Tooltip
      content={
        <div className="flex flex-col gap-0.5">
          {ITEMS.map((it) => (
            <span key={it.key} className="flex items-center gap-1.5 text-[11px]">
              <Icon name={status[it.key] ? 'check' : 'x'} size={11} />
              {it.label}
            </span>
          ))}
        </div>
      }
    >
      <span className="inline-flex">
        <Badge variant={variant}>
          <Icon name="key" size={11} /> {count}/{total}
        </Badge>
      </span>
    </Tooltip>
  )
}
