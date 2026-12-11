'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { api } from '@/lib/api'
import { precisaOnboarding } from '@/lib/tenant-resolution'
import { isValidCpfOuCnpj, isValidTelefoneBR } from '@/lib/validators'
import { unmask } from '@/lib/masks'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MaskedInput } from '@/components/ui/masked-input'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

/**
 * E10 P1 — Onboarding obrigatório (modal que trava).
 *
 * Aparece no 1º load após o login, SÓ para o admin da conta, quando o backend marca
 * `tenant.onboarding_pending` (documento do escritório + telefone ainda faltando) e a conta não
 * está bloqueada/arquivada. É NÃO-FECHÁVEL: sem X, sem ESC, sem clique fora — a decisão de exibir e
 * de gravar é reforçada no servidor (`/tenant-onboarding` revalida admin + DV; empty nunca apaga).
 *
 * Obrigatórios: documento fiscal (CPF ou CNPJ, valida DV) + telefone com DDD.
 * Opcionais: nome de quem responde, nome do escritório, e-mail de contato, endereço (1 linha),
 *            porte e "como conheceu" (ouro de marketing).
 */

// Selects fixos (mesmos rótulos do Fiscalrural).
const PORTES = [
  { value: 'somente_eu', label: 'Somente eu' },
  { value: '2_5', label: '2 a 5 pessoas' },
  { value: '6_10', label: '6 a 10 pessoas' },
  { value: '11_25', label: '11 a 25 pessoas' },
  { value: '26_50', label: '26 a 50 pessoas' },
  { value: '51_100', label: '51 a 100 pessoas' },
  { value: 'mais_100', label: 'Mais de 100 pessoas' },
]

const ORIGENS = [
  { value: 'google', label: 'Google' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'indicacao', label: 'Indicação' },
  { value: 'grupo', label: 'Grupo de WhatsApp/Telegram' },
  { value: 'evento', label: 'Evento' },
  { value: 'outro', label: 'Outro' },
]

const schema = z.object({
  // Obrigatórios — validação de UX espelhada no backend.
  doc: z.string().refine((v) => isValidCpfOuCnpj(v), 'Informe um CPF ou CNPJ válido'),
  phone: z.string().refine((v) => isValidTelefoneBR(v), 'Informe um telefone com DDD válido'),
  // Opcionais.
  resp_name: z.string().max(255).optional().or(z.literal('')),
  office_name: z.string().max(255).optional().or(z.literal('')),
  contact_email: z.string().email('E-mail inválido').max(255).optional().or(z.literal('')),
  contact_address: z.string().max(500).optional().or(z.literal('')),
  company_size: z.string().optional().or(z.literal('')),
  acquisition_source: z.string().optional().or(z.literal('')),
})
type FormData = z.infer<typeof schema>

export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const { user, refreshUser } = useAuth()
  const { selectedTenant } = useTenant()

  // Fecha o modal NA HORA ao salvar, por estado local — não depende do TenantContext (que o
  // refreshUser não atualiza) nem de reload. Ao recarregar depois, o /auth/me fresco já vem com
  // onboarding_pending=false, então não reaparece.
  const [concluido, setConcluido] = useState(false)
  const aberto = precisaOnboarding(selectedTenant) && !concluido

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      doc: '',
      phone: '',
      resp_name: user?.user_name ?? '',
      office_name: selectedTenant?.tenant_name ?? '',
      contact_email: '',
      contact_address: '',
      company_size: '',
      acquisition_source: '',
    },
  })

  const companySize = watch('company_size')
  const source = watch('acquisition_source')

  async function onSubmit(data: FormData) {
    if (!selectedTenant) return
    try {
      await api.post('/tenant-onboarding', {
        // A borda envia o identificador; o backend resolve e valida o tenant + posse (admin).
        tenant_uid: selectedTenant.tenant_uid,
        tenant_id: selectedTenant.tenant_id,
        doc: unmask(data.doc),
        phone: unmask(data.phone),
        resp_name: data.resp_name?.trim() || undefined,
        office_name: data.office_name?.trim() || undefined,
        contact_email: data.contact_email?.trim() || undefined,
        contact_address: data.contact_address?.trim() || undefined,
        company_size: data.company_size || undefined,
        acquisition_source: data.acquisition_source || undefined,
      })
      setConcluido(true) // fecha o modal imediatamente
      void refreshUser() // sincroniza o AuthContext em background (não bloqueia o fecho)
      toast.success('Cadastro concluído! Bem-vindo ao Fiscerto.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar. Tente novamente.')
    }
  }

  return (
    <>
      {children}
      <Dialog open={aberto}>
        <DialogContent
          showCloseButton={false}
          onEscapeKeyDown={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className="sm:max-w-xl"
        >
          <DialogHeader>
            <DialogTitle>Complete o cadastro do escritório</DialogTitle>
            <DialogDescription>
              Precisamos de dois dados para liberar sua conta. Leva menos de um minuto — o resto é
              opcional e pode ser editado depois em Configurações.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="hf-grid-2">
              <Field label="CPF ou CNPJ do escritório" required error={errors.doc?.message}>
                <MaskedInput
                  mask="cpfCnpj"
                  placeholder="00.000.000/0000-00"
                  aria-invalid={!!errors.doc}
                  onValueChange={({ raw }) => setValue('doc', raw, { shouldValidate: true })}
                />
              </Field>

              <Field label="Telefone (com DDD)" required error={errors.phone?.message}>
                <MaskedInput
                  mask="phone"
                  placeholder="(11) 99999-9999"
                  aria-invalid={!!errors.phone}
                  onValueChange={({ raw }) => setValue('phone', raw, { shouldValidate: true })}
                />
              </Field>
            </div>

            <div className="hf-grid-2">
              <Field label="Seu nome" error={errors.resp_name?.message}>
                <Input {...register('resp_name')} placeholder="Quem responde pela conta" />
              </Field>

              <Field label="Nome do escritório" error={errors.office_name?.message}>
                <Input {...register('office_name')} placeholder="Contabilidade Silva" />
              </Field>
            </div>

            <div className="hf-grid-2">
              <Field label="E-mail de contato" error={errors.contact_email?.message}>
                <Input type="email" {...register('contact_email')} placeholder="contato@exemplo.com" />
              </Field>

              <Field label="Endereço" error={errors.contact_address?.message}>
                <Input {...register('contact_address')} placeholder="Rua, nº, cidade" />
              </Field>
            </div>

            <div className="hf-grid-2">
              <Field label="Porte do escritório">
                <Select
                  value={companySize || undefined}
                  onValueChange={(v) => setValue('company_size', v, { shouldValidate: true })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {PORTES.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Como você conheceu o Fiscerto?">
                <Select
                  value={source || undefined}
                  onValueChange={(v) => setValue('acquisition_source', v, { shouldValidate: true })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {ORIGENS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            {/* Uma etapa só; botão sempre clicável — clicar inválido REVELA os erros, não fica mudo. */}
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting && <Spinner size={12} />} Concluir cadastro
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
