'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { api } from '@/lib/api'
import type { Company } from '@/lib/types'

/**
 * E7 — Diálogo de exclusão DEFINITIVA (hard delete) de empresa.
 *
 * Só deve ser aberto para empresas ARQUIVADAS. Pede a digitação do NOME EXATO da
 * empresa (padrão GitHub) — validação de UX; o backend RECONFERE o nome, exige
 * status='archived' e faz o DELETE com trava de corrida. A checagem aqui é só
 * apresentação: quem decide é o flow `/companies-hard-delete`.
 */
export function HardDeleteCompanyDialog({
  open,
  onOpenChange,
  company,
  tenantId,
  onDeleted,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  company: Company | null
  tenantId: number
  onDeleted?: () => void
}) {
  const [typed, setTyped] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (open) setTyped('')
  }, [open, company?.company_id])

  if (!company) return null

  const alvo = company.company_nome.trim()
  const bate = typed.trim().toLowerCase() === alvo.toLowerCase()

  const excluir = async () => {
    if (!bate) return
    setSubmitting(true)
    try {
      const r = await api.post<{ deleted?: boolean; error?: string }>('/companies-hard-delete', {
        tenant_id: tenantId,
        company_id: company.company_id,
        confirm_name: typed.trim(),
      })
      if (r?.error) throw new Error(r.error)
      toast.success('Empresa excluída definitivamente')
      onOpenChange(false)
      onDeleted?.()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Erro ao excluir'
      const amigavel =
        msg === 'NAME_MISMATCH'
          ? 'O nome digitado não confere.'
          : msg === 'NOT_ARCHIVED'
            ? 'A empresa precisa estar arquivada antes de excluir.'
            : msg === 'NOT_FOUND'
              ? 'Empresa não encontrada.'
              : msg
      toast.error(amigavel)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Excluir empresa definitivamente</DialogTitle>
          <DialogDescription>
            Esta ação é <strong>irreversível</strong>. Além do cadastro de{' '}
            <strong>{company.company_nome}</strong>, serão apagados em definitivo:
          </DialogDescription>
        </DialogHeader>

        <ul className="ml-4 list-disc space-y-1 text-[13px] text-[var(--text-secondary)]">
          <li>as notas baixadas e os pedidos/agendamentos de download desta empresa;</li>
          <li>o status das credenciais locais (SEFAZ/certificado) sincronizado do Desktop;</li>
          <li>
            o histórico de cobrança de produtos auditados desta empresa — recadastrar o mesmo CNPJ e
            reauditar <strong>cobra novamente</strong>.
          </li>
          <li>
            as auditorias fiscais já feitas <strong>não são apagadas</strong> (ficam preservadas, sem
            empresa vinculada).
          </li>
        </ul>

        <Field
          label={`Para confirmar, digite o nome exato da empresa: “${alvo}”`}
          hint="A conferência final é feita no servidor."
        >
          <Input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={alvo}
            autoComplete="off"
            aria-invalid={typed.length > 0 && !bate}
          />
        </Field>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button variant="destructive" onClick={excluir} disabled={!bate || submitting}>
            {submitting && <Spinner size={12} />} Excluir definitivamente
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
