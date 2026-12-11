'use client'

import { useEffect, useState } from 'react'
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
import { ToggleGroup } from '@/components/ui/toggle-group'
import { WaitlistManager } from '@/components/admin/WaitlistManager'

const MASTER_SETTINGS = [
  { key: 'default_ai_multiplier', label: 'Multiplicador de custo IA (padrão)', placeholder: '7.0' },
  { key: 'default_ai_fixed_fee', label: 'Taxa fixa de IA em R$ (padrão)', placeholder: '0.05' },
]

// E11 — defaults GLOBAIS de cobrança que o motor (resolve_billing_rates) realmente lê.
// São o nível 1 dos 3 (global → por tenant → por relação pai→filho). Um tenant sem override usa estes.
const BILLING_SETTINGS = [
  { key: 'billing_base_monthly_fee', label: 'Mensalidade base (R$/mês)', placeholder: '200.00' },
  { key: 'billing_download_monthly_fee', label: 'Add-on Baixar Notas — mensal (R$)', placeholder: '300.00' },
  { key: 'billing_max_companies_included', label: 'Empresas incluídas na base', placeholder: '100' },
  { key: 'billing_extra_company_fee', label: 'Empresa extra (R$/mês)', placeholder: '1.00' },
  { key: 'billing_included_downloads_per_company', label: 'Baixas incluídas por empresa/mês', placeholder: '2' },
  { key: 'billing_extra_download_fee', label: 'Baixa/agendamento extra (R$)', placeholder: '1.00' },
]

export default function SettingsSistemaPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { selectedTenant } = useTenant()
  const isMaster = !!(user?.user_is_master_admin && selectedTenant?.tenant_is_master)

  const [masterSettings, setMasterSettings] = useState<Record<string, string>>({})
  const [savingMaster, setSavingMaster] = useState(false)
  const [testingConnection, setTestingConnection] = useState(false)

  useEffect(() => {
    if (!isMaster) {
      router.push('/settings/empresa')
      return
    }
    api.get<{ settings: { setting_key: string; setting_value: string }[] }>('/master-settings')
      .then(r => {
        const map: Record<string, string> = {}
        r.settings?.forEach(s => { map[s.setting_key] = s.setting_value })
        setMasterSettings(map)
      })
      .catch(() => {})
  }, [isMaster, router])

  const saveMasterSetting = async (key: string, value: string) => {
    setSavingMaster(true)
    try {
      await api.post('/master-settings', { key, value })
      toast.success('Configuração salva')
    } catch {
      toast.error('Erro ao salvar')
    } finally {
      setSavingMaster(false)
    }
  }

  // Quem pesquisa o NCM na web. A tela só oferece as opções; quem valida o valor é o backend
  // (API-Master-Settings recusa qualquer coisa fora de grok|gemini|v4). Se o salvar falhar, volta ao anterior.
  type MotorBusca = 'grok' | 'gemini' | 'v4'
  const ROTULO_MOTOR: Record<MotorBusca, string> = { gemini: 'Gemini', grok: 'Grok', v4: 'busca própria (v4)' }
  const valorMotor = masterSettings['fiscal_audit_busca_modelo']
  const motorBusca: MotorBusca = valorMotor === 'gemini' || valorMotor === 'v4' ? valorMotor : 'grok'
  const trocarMotor = async (novo: MotorBusca) => {
    if (novo === motorBusca) return
    const anterior = motorBusca
    setMasterSettings(s => ({ ...s, fiscal_audit_busca_modelo: novo }))
    setSavingMaster(true)
    try {
      await api.post('/master-settings', { key: 'fiscal_audit_busca_modelo', value: novo })
      toast.success(`A busca de NCM agora usa a ${ROTULO_MOTOR[novo]}`)
    } catch {
      setMasterSettings(s => ({ ...s, fiscal_audit_busca_modelo: anterior }))
      toast.error('Não foi possível trocar o motor de busca')
    } finally {
      setSavingMaster(false)
    }
  }

  // (tarefa 25) Quem tira os itens da fila de auditoria. 'servico' = o trabalhador dentro do busca-ncm (vários
  // itens ao mesmo tempo, sem uma execução do n8n por produto); qualquer outro valor = o cron do n8n, como antes.
  // Quem decide é o banco (fiscal_audit_arrendar_itens e o trabalhador leem a configuração); a tela só troca.
  type MotorFila = 'n8n' | 'servico'
  const motorFila: MotorFila = masterSettings['fiscal_audit_motor_fila'] === 'servico' ? 'servico' : 'n8n'
  const trocarFila = async (novo: MotorFila) => {
    if (novo === motorFila) return
    const anterior = motorFila
    setMasterSettings(s => ({ ...s, fiscal_audit_motor_fila: novo }))
    setSavingMaster(true)
    try {
      await api.post('/master-settings', { key: 'fiscal_audit_motor_fila', value: novo })
      toast.success(novo === 'servico' ? 'A fila agora é processada pelo serviço de auditoria' : 'A fila voltou para o n8n')
    } catch {
      setMasterSettings(s => ({ ...s, fiscal_audit_motor_fila: anterior }))
      toast.error('Não foi possível trocar quem processa a fila')
    } finally {
      setSavingMaster(false)
    }
  }

  // (tarefa 23) As respostas gerais da pré-auditoria (segmento, granel, TEMP, congelado, carne) entram como contexto
  // da busca v4. Quem monta o texto e decide se ele vale para o produto é o banco (v5_contexto_empresa); a tela só troca.
  type ContextoV4 = 'on' | 'off'
  const contextoV4: ContextoV4 = masterSettings['fiscal_audit_v4_contexto_empresa'] === 'on' ? 'on' : 'off'
  const trocarContexto = async (novo: ContextoV4) => {
    if (novo === contextoV4) return
    const anterior = contextoV4
    setMasterSettings(s => ({ ...s, fiscal_audit_v4_contexto_empresa: novo }))
    setSavingMaster(true)
    try {
      await api.post('/master-settings', { key: 'fiscal_audit_v4_contexto_empresa', value: novo })
      toast.success(novo === 'on' ? 'A busca passa a usar as respostas gerais da empresa' : 'A busca voltou a rodar sem o contexto da empresa')
    } catch {
      setMasterSettings(s => ({ ...s, fiscal_audit_v4_contexto_empresa: anterior }))
      toast.error('Não foi possível trocar o contexto da busca')
    } finally {
      setSavingMaster(false)
    }
  }

  const testUnaragConnection = async () => {
    if (!selectedTenant) return
    setTestingConnection(true)
    try {
      await api.post('/device/tenant-exists', { tenant_id: selectedTenant.tenant_id })
      toast.success('Conexão OK — UnaragConsole respondeu')
    } catch {
      toast.error('Sem resposta do UnaragConsole')
    } finally {
      setTestingConnection(false)
    }
  }

  if (!isMaster) return null

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Sistema"
        description="Configurações globais aplicadas a todos os tenants."
      />

      <div className="space-y-4">
        {/* O4.4b — modo manutenção do sistema inteiro. */}
        <Card>
          <CardHeader>
            <CardTitle>Modo manutenção</CardTitle>
            <CardDescription>
              Quando LIGADO, todos os usuários veem uma tela de manutenção e as APIs respondem 503. Você
              (master) cai na tela de manutenção com um botão para desligar. Use em janelas de deploy/correção.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Mensagem exibida" hint="Texto na tela de manutenção. Vazio = mensagem padrão. Salve ANTES de ligar.">
              <div className="flex gap-2">
                <Input
                  type="text"
                  value={masterSettings['system_maintenance_message'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, system_maintenance_message: e.target.value }))}
                  placeholder="Voltamos já — manutenção rápida em andamento."
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('system_maintenance_message', masterSettings['system_maintenance_message'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
            <Field label="Manutenção" hint="Ao LIGAR, você cai na tela de manutenção (com botão de desligar lá).">
              <Button
                variant={(masterSettings['system_maintenance_mode'] ?? 'false') === 'true' ? 'default' : 'outline'}
                size="sm"
                disabled={savingMaster}
                onClick={() => {
                  const next = (masterSettings['system_maintenance_mode'] ?? 'false') === 'true' ? 'false' : 'true'
                  setMasterSettings(s => ({ ...s, system_maintenance_mode: next }))
                  saveMasterSetting('system_maintenance_mode', next)
                }}
              >
                {(masterSettings['system_maintenance_mode'] ?? 'false') === 'true' ? '🔴 MANUTENÇÃO LIGADA' : '⚪ Manutenção desligada'}
              </Button>
            </Field>
          </CardContent>
        </Card>

        {/* O4.4c/d — bloqueios de acesso: cadastro e adição de créditos. */}
        <Card>
          <CardHeader>
            <CardTitle>Bloqueios de acesso</CardTitle>
            <CardDescription>
              Bloqueie temporariamente a criação de novas contas ou a adição de créditos. Quando LIGADO, quem
              tenta cai numa fila de espera (veja e notifique abaixo). Você (master) não é afetado.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Criação de conta" hint="LIGADO: novos cadastros são barrados; a tela de cadastro vira fila de espera (nome/e-mail/telefone).">
              <Button
                variant={(masterSettings['system_signup_blocked'] ?? 'false') === 'true' ? 'default' : 'outline'}
                size="sm"
                disabled={savingMaster}
                onClick={() => {
                  const next = (masterSettings['system_signup_blocked'] ?? 'false') === 'true' ? 'false' : 'true'
                  setMasterSettings(s => ({ ...s, system_signup_blocked: next }))
                  saveMasterSetting('system_signup_blocked', next)
                }}
              >
                {(masterSettings['system_signup_blocked'] ?? 'false') === 'true' ? '🔴 CADASTRO BLOQUEADO' : '⚪ Cadastro liberado'}
              </Button>
            </Field>
            <Field label="Adicionar créditos" hint="LIGADO: adicionar créditos é barrado; o modal vira 'avise-me quando reabrir' e registra quem tentou.">
              <Button
                variant={(masterSettings['system_credits_blocked'] ?? 'false') === 'true' ? 'default' : 'outline'}
                size="sm"
                disabled={savingMaster}
                onClick={() => {
                  const next = (masterSettings['system_credits_blocked'] ?? 'false') === 'true' ? 'false' : 'true'
                  setMasterSettings(s => ({ ...s, system_credits_blocked: next }))
                  saveMasterSetting('system_credits_blocked', next)
                }}
              >
                {(masterSettings['system_credits_blocked'] ?? 'false') === 'true' ? '🔴 CRÉDITOS BLOQUEADOS' : '⚪ Créditos liberados'}
              </Button>
            </Field>
          </CardContent>
        </Card>

        <WaitlistManager />

        <Card>
          <CardHeader>
            <CardTitle>Configurações globais de IA</CardTitle>
            <CardDescription>
              Valores padrão usados quando um tenant não tem taxas específicas configuradas.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {MASTER_SETTINGS.map(({ key, label, placeholder }) => (
              <Field key={key} label={label}>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    value={masterSettings[key] ?? ''}
                    onChange={e => setMasterSettings(s => ({ ...s, [key]: e.target.value }))}
                    placeholder={placeholder}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={savingMaster}
                    onClick={() => saveMasterSetting(key, masterSettings[key] ?? '')}
                  >
                    Salvar
                  </Button>
                </div>
              </Field>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cobrança — mensalidade e baixar notas</CardTitle>
            <CardDescription>
              Valores globais padrão. Um tenant sem valor próprio usa estes; o valor por tenant é definido
              em <strong>Tenants → Taxas</strong>. Deixe em branco para manter o padrão do sistema.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {BILLING_SETTINGS.map(({ key, label, placeholder }) => (
              <Field key={key} label={label}>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={masterSettings[key] ?? ''}
                    onChange={e => setMasterSettings(s => ({ ...s, [key]: e.target.value }))}
                    placeholder={placeholder}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={savingMaster}
                    onClick={() => saveMasterSetting(key, masterSettings[key] ?? '')}
                  >
                    Salvar
                  </Button>
                </div>
              </Field>
            ))}
          </CardContent>
        </Card>

        {/* E13 — o câmbio que fecha a conta de custo. Card próprio, e não mais um campo na lista
            de cobrança acima, porque ele não cobra ninguém: só converte o que NÓS pagamos. */}
        <Card>
          <CardHeader>
            <CardTitle>Cotação do dólar</CardTitle>
            <CardDescription>
              Pagamos a IA em dólar e recebemos em real. Este é o valor usado em{' '}
              <strong>Custo e lucro</strong> para converter o custo real. É manual de propósito —
              pode deixar acima da cotação de mercado, para a margem ter folga. O painel mostra em
              todas as telas qual cotação usou.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Field
              label="US$ 1 equivale a (R$)"
              hint="Padrão 6,00. Vale para o painel de custo e lucro — não altera nenhuma cobrança de cliente."
            >
              <div className="flex gap-2">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={masterSettings['billing_usd_brl_rate'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, billing_usd_brl_rate: e.target.value }))}
                  placeholder="6.00"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('billing_usd_brl_rate', masterSettings['billing_usd_brl_rate'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Auditoria Fiscal</CardTitle>
            <CardDescription>
              Thresholds de auto-aprovação e de confiança do NCM (busca com IA), e timeout default para auditorias de NF-e. Cada tenant pode sobrescrever em &quot;Clientes &gt; Taxas&quot;.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field
              label="Habilitar IA na auditoria"
              hint="Quando DESLIGADO, itens cuja confiança do classificador fica abaixo do limiar NÃO são enviados à IA — caem como ERRO (sem gastar créditos de IA nem alimentar o aprendizado). Útil para testar auditorias sem custo. Padrão: ligado."
            >
              <Button
                variant={(masterSettings['fiscal_audit_ai_enabled'] ?? 'true') !== 'false' ? 'default' : 'outline'}
                size="sm"
                disabled={savingMaster}
                onClick={() => {
                  const next = (masterSettings['fiscal_audit_ai_enabled'] ?? 'true') !== 'false' ? 'false' : 'true'
                  setMasterSettings(s => ({ ...s, fiscal_audit_ai_enabled: next }))
                  saveMasterSetting('fiscal_audit_ai_enabled', next)
                }}
              >
                {(masterSettings['fiscal_audit_ai_enabled'] ?? 'true') !== 'false' ? '🟢 IA ATIVADA' : '🔴 IA DESATIVADA'}
              </Button>
            </Field>
            <Field
              label="Quem pesquisa o NCM na web"
              hint="Vale para as próximas buscas. Todos passam pelas mesmas travas (dúvida vira pergunta ao contador). Busca própria (v4): Google pelo Serper + 3 modelos (Gemma, Qwen, GLM) + Jev, com o motor de query como prova; 99,4% de acerto respondendo 80,9% dos itens em 1.000 produtos inéditos; ~US$ 0,004 por item buscado (~R$ 0,025); quando não tem certeza, pergunta ao contador entre 2 opções. Gemini 3.8 Flash: 95,9% na bancada; ~US$ 0,011 a 0,069 por item. Grok 4.3: ~US$ 0,043 por item. Se a v4 falhar, o item volta para a fila e tenta de novo (não cai no Gemini). O custo de cada um aparece separado em Custo e lucro."
            >
              <ToggleGroup
                ariaLabel="Motor da busca de NCM"
                value={motorBusca}
                onValueChange={trocarMotor}
                options={[
                  { value: 'v4', label: 'Busca própria (v4)' },
                  { value: 'gemini', label: 'Gemini 3.8 Flash' },
                  { value: 'grok', label: 'Grok 4.3' },
                ]}
              />
            </Field>
            <Field
              label="Contexto da empresa na busca própria (v4)"
              hint="Ligado: as respostas gerais que o contador deu na pré-auditoria do Desktop (segmento, carne resfriada ou congelada, granel, TEMP, congelado cru ou pronto) vão junto na pesquisa do NCM, só nos produtos a que dizem respeito. Empresa sem resposta, ou que respondeu 'supermercado', pesquisa exatamente como hoje. Só vale com a busca própria (v4). Padrão: desligado, até a medição com e sem contexto."
            >
              <ToggleGroup
                ariaLabel="Contexto da empresa na busca própria"
                value={contextoV4}
                onValueChange={trocarContexto}
                options={[
                  { value: 'off', label: 'Desligado' },
                  { value: 'on', label: 'Ligado' },
                ]}
              />
            </Field>
            <Field
              label="Quem processa a fila de auditoria"
              hint="n8n: o cron manda os itens um a um para o flow (como sempre foi). Serviço: o trabalhador dentro do busca-ncm processa vários itens ao mesmo tempo, sem uma execução do n8n por produto — só funciona com a busca própria (v4) e com o serviço configurado (WORKER_ON). Troca na hora, sem deploy; para voltar, escolha n8n."
            >
              <ToggleGroup
                ariaLabel="Quem processa a fila de auditoria"
                value={motorFila}
                onValueChange={trocarFila}
                options={[
                  { value: 'n8n', label: 'n8n (cron)' },
                  { value: 'servico', label: 'Serviço de auditoria' },
                ]}
              />
            </Field>
            <Field
              label="Itens ao mesmo tempo no serviço de auditoria"
              hint="Só vale com 'Serviço de auditoria' acima. Entre 1 e 200 (padrão: 20). Suba aos poucos, olhando o servidor e o limite do Serper."
            >
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="1"
                  max="200"
                  step="5"
                  value={masterSettings['fiscal_audit_worker_concorrencia'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, fiscal_audit_worker_concorrencia: e.target.value }))}
                  placeholder="20"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('fiscal_audit_worker_concorrencia', masterSettings['fiscal_audit_worker_concorrencia'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
            <Field
              label="Threshold mínimo de match (%)"
              hint="Itens com score de nome ≥ esse valor são auto-aprovados (padrão: 95)"
            >
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={masterSettings['fiscal_audit_match_threshold'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, fiscal_audit_match_threshold: e.target.value }))}
                  placeholder="95"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('fiscal_audit_match_threshold', masterSettings['fiscal_audit_match_threshold'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
            <Field
              label="Limiar de confiança do NCM (%)"
              hint="Abaixo desse valor o classificador de tokens não confia e aciona a busca com IA (padrão: 85)"
            >
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={masterSettings['fiscal_audit_ncm_confidence_threshold'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, fiscal_audit_ncm_confidence_threshold: e.target.value }))}
                  placeholder="70"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('fiscal_audit_ncm_confidence_threshold', masterSettings['fiscal_audit_ncm_confidence_threshold'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
            <Field
              label="Tempo máximo de avaliação (segundos)"
              hint="Após esse tempo, itens não avaliados são marcados como erro (padrão: 180)"
            >
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="30"
                  step="10"
                  value={masterSettings['fiscal_audit_timeout_seconds'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, fiscal_audit_timeout_seconds: e.target.value }))}
                  placeholder="180"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('fiscal_audit_timeout_seconds', masterSettings['fiscal_audit_timeout_seconds'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
            {/* (escala A, 109_) quantos itens a fila de auditoria manda avaliar por minuto, somando todos os
                clientes — a fila alterna entre eles. O banco trava em 1..200; subir só depois de medir
                CPU/RAM do n8n numa auditoria grande. */}
            <Field
              label="Itens avaliados por minuto (vazão da fila)"
              hint="Soma de todos os clientes; a fila alterna entre eles. Entre 1 e 200 (padrão: 20). Suba aos poucos, olhando o servidor."
            >
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="1"
                  max="200"
                  step="5"
                  value={masterSettings['fiscal_audit_vazao_por_minuto'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, fiscal_audit_vazao_por_minuto: e.target.value }))}
                  placeholder="20"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('fiscal_audit_vazao_por_minuto', masterSettings['fiscal_audit_vazao_por_minuto'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cobrança por produto auditado</CardTitle>
            <CardDescription>
              Preço padrão (R$) cobrado por produto novo auditado, uma vez por empresa. Cada tenant
              pode ter um preço próprio em &quot;Tenants &gt; Taxas&quot;, e cada relação pai→filho em
              &quot;Clientes &gt; Taxas&quot;.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field
              label="Preço por produto auditado (R$)"
              hint="Valor cobrado uma única vez por produto, por empresa (padrão: 0.30)"
            >
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={masterSettings['audit_item_unit_price'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, audit_item_unit_price: e.target.value }))}
                  placeholder="0.30"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('audit_item_unit_price', masterSettings['audit_item_unit_price'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Programa de indicação</CardTitle>
            <CardDescription>
              Valor <strong>global</strong>: vale para todos os tenants e é lido dinamicamente em
              toda a plataforma. Mudou aqui, mudou em todo lugar — sem deploy. Lembre que
              1 crédito = R$ 1.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field
              label="Programa ativo"
              hint="Desligado, ninguém vê o link de indicação e nenhuma recompensa é paga. Indicações já registradas ficam pendentes e voltam a valer quando religar."
            >
              <Button
                variant={(masterSettings['referral_enabled'] ?? 'false') === 'true' ? 'default' : 'outline'}
                size="sm"
                disabled={savingMaster}
                onClick={() => {
                  const next = (masterSettings['referral_enabled'] ?? 'false') === 'true' ? 'false' : 'true'
                  setMasterSettings(s => ({ ...s, referral_enabled: next }))
                  saveMasterSetting('referral_enabled', next)
                }}
              >
                {(masterSettings['referral_enabled'] ?? 'false') === 'true' ? '🟢 ATIVO' : '⚪ DESATIVADO'}
              </Button>
            </Field>

            <Field
              label="Recompensa por indicação (créditos)"
              hint="Quanto quem INDICOU ganha quando o indicado faz o primeiro pagamento aprovado. Quem foi indicado não ganha nada."
            >
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={masterSettings['referral_reward_credits'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, referral_reward_credits: e.target.value }))}
                  placeholder="0"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('referral_reward_credits', masterSettings['referral_reward_credits'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>

            <Field
              label="Pagamento mínimo para valer (R$)"
              hint="Pagamento abaixo disso não gera recompensa. Sem um mínimo, um pagamento de R$ 5 compraria a recompensa inteira."
            >
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={masterSettings['referral_min_payment'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, referral_min_payment: e.target.value }))}
                  placeholder="20"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('referral_min_payment', masterSettings['referral_min_payment'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>

            {/* Combinação que parece funcionar e não paga nada: programa ligado com recompensa 0.
                O gatilho sai fora quando a recompensa é <= 0, então a indicação ficaria eternamente
                "pendente" sem ninguém entender por quê. Vale um aviso na cara. */}
            {(masterSettings['referral_enabled'] ?? 'false') === 'true' &&
              Number(masterSettings['referral_reward_credits'] ?? 0) <= 0 && (
                <p className="text-[12px] text-[var(--warning-700)]">
                  O programa está ativo, mas a recompensa é 0 — nenhuma indicação vai gerar crédito.
                  Defina um valor acima de zero.
                </p>
              )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Documentos legais</CardTitle>
            <CardDescription>
              Identificação do controlador exibida nos <strong>Termos de Uso</strong> e na
              <strong> Política de Privacidade</strong>. Enquanto estiver vazio, os documentos
              avisam que a identificação está pendente — nunca exibem um dado de exemplo.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="Razão social do controlador" hint="Quem responde legalmente pelos dados. Aparece nos Termos de Uso e na Política de Privacidade.">
              <div className="flex gap-2">
                <Input
                  type="text"
                  value={masterSettings['legal_controlador_nome'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, legal_controlador_nome: e.target.value }))}
                  placeholder="Fiscerto Ltda"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('legal_controlador_nome', masterSettings['legal_controlador_nome'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
            <Field label="CNPJ do controlador" hint="Só dígitos ou formatado — o texto aparece exatamente como digitado aqui.">
              <div className="flex gap-2">
                <Input
                  type="text"
                  value={masterSettings['legal_controlador_cnpj'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, legal_controlador_cnpj: e.target.value }))}
                  placeholder="00.000.000/0001-00"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('legal_controlador_cnpj', masterSettings['legal_controlador_cnpj'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
            <Field label="Endereço do controlador" hint="Endereço completo. Fica visível nos documentos legais (que são públicos por natureza).">
              <div className="flex gap-2">
                <Input
                  type="text"
                  value={masterSettings['legal_controlador_endereco'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, legal_controlador_endereco: e.target.value }))}
                  placeholder="Rua Exemplo, 100 — Goiânia/GO"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('legal_controlador_endereco', masterSettings['legal_controlador_endereco'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
            <Field label="E-mail do encarregado (DPO)" hint="Canal para pedidos de titulares (LGPD, art. 41). Enquanto vazio, os documentos mandam a pessoa para o suporte.">
              <div className="flex gap-2">
                <Input
                  type="email"
                  value={masterSettings['legal_dpo_email'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, legal_dpo_email: e.target.value }))}
                  placeholder="privacidade@seudominio.com.br"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('legal_dpo_email', masterSettings['legal_dpo_email'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sistema</CardTitle>
            <CardDescription>
              Configurações gerais exibidas no frontend para todos os usuários.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field
              label="Link dos termos de uso"
              hint="URL exibida no checkbox de cadastro de novos usuários"
            >
              <div className="flex gap-2">
                <Input
                  type="url"
                  value={masterSettings['tos_url'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, tos_url: e.target.value }))}
                  placeholder="https://..."
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('tos_url', masterSettings['tos_url'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Integração UnaragAPI</CardTitle>
            <CardDescription>URL base do UnaragConsole (dispositivo local do cliente).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Field label="URL do UnaragAPI">
              <div className="flex gap-2">
                <Input
                  type="url"
                  value={masterSettings['device_api_url'] ?? ''}
                  onChange={e => setMasterSettings(s => ({ ...s, device_api_url: e.target.value }))}
                  placeholder="https://device.example.com"
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={savingMaster}
                  onClick={() => saveMasterSetting('device_api_url', masterSettings['device_api_url'] ?? '')}
                >
                  Salvar
                </Button>
              </div>
            </Field>
            <Button
              variant="outline"
              size="sm"
              disabled={testingConnection}
              onClick={testUnaragConnection}
            >
              {testingConnection && <Spinner size={12} />}
              {testingConnection ? 'Testando...' : 'Testar conexão'}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
