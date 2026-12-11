export interface User {
  user_id: number
  user_email: string
  user_name: string
  user_avatar_url: string | null
  user_email_verified: boolean
  user_is_master_admin: boolean
  user_status: string
}

export interface TenantRelationship {
  rel_id: string
  rel_parent_tenant_id: number
  rel_parent_tenant_name: string
  rel_parent_tenant_logo_url: string | null
  rel_parent_tenant_theme: 'mono' | 'blue' | 'green' | 'cream' | null  // paleta herdada do pai
  // Whitelabel do cabeçalho herdado do pai (2 modos de marca). Ver lib/branding.ts.
  rel_parent_tenant_brand_mode: 'logo_text' | 'wordmark' | null
  rel_parent_tenant_brand_title: string | null
  rel_parent_tenant_wordmark_url: string | null
  rel_date_creation: string | null     // usado p/ eleger o pai primário (vínculo mais antigo)
  rel_name: string | null              // nome que o pai deu ao filho
  rel_description: string | null       // descrição que o pai deu ao filho
  rel_external_id: string | null
  rel_is_blocked: boolean
  rel_credits: number
  rel_ai_cost_multiplier: number | null
  rel_ai_fixed_fee: number | null
  rel_subscription_fee: number | null
}

export interface Tenant {
  tenant_id: number
  tenant_uid: string                    // UUID externo (device-auth → HubFiscal.Api)
  tenant_name: string
  tenant_description: string | null
  tenant_slug: string
  tenant_state: string | null
  tenant_is_master: boolean
  /** P6.6 — so' etiqueta: nao bloqueia nem isenta de cobranca. Quem excluir teste dos
   *  relatorios filtra por ela. Opcional porque endpoints antigos nao devolvem o campo. */
  tenant_is_test?: boolean
  tenant_is_archived: boolean
  tenant_is_blocked: boolean
  tenant_credits: number
  tenant_user_role: 'admin' | 'normal' | 'agents_admin'
  tenant_logo_url: string | null
  tenant_theme: 'mono' | 'blue' | 'green' | 'cream' | null   // paleta whitelabel
  // Whitelabel do cabeçalho (2 modos de marca). Ver lib/branding.ts.
  tenant_brand_mode: 'logo_text' | 'wordmark' | null
  tenant_brand_title: string | null
  tenant_wordmark_url: string | null
  tenant_ai_cost_multiplier: number | null
  tenant_ai_fixed_fee: number | null
  tenant_subscription_fee: number | null
  tenant_has_download_addon: boolean        // contratou o add-on de baixar notas
  tenant_audit_item_price: number | null   // preço por produto auditado (master define). null = global
  // E11 — overrides de cobrança por tenant. null = usa o default global (billing_*).
  tenant_download_monthly_fee: number | null
  tenant_max_companies_included: number | null
  tenant_extra_company_fee: number | null
  tenant_included_downloads_per_company: number | null
  tenant_extra_download_fee: number | null
  tenant_sub_paid_current_month: boolean
  tenant_is_subscription_client: boolean
  tenant_parents: TenantRelationship[]  // relações onde este é filho
  tenant_is_parent: boolean             // true se for pai de algum tenant
  tenant_can_have_children: boolean     // master habilita; gate p/ ter subtenants ("Clientes")
  // E-mails dos usuários da conta, para a busca da tela /tenants. O backend (`tenants-list`) só
  // preenche para o admin master; para os demais vem `[]`.
  tenant_user_emails?: string[]
  // Filhos desta conta, JÁ resolvidos pelo backend (`tenants-list`). Antes a tela descobria isso
  // varrendo a lista inteira de tenants no navegador — o que deixou de existir quando a listagem
  // passou a vir paginada: com 50 por página, o pai e o filho quase nunca caem na mesma página, e
  // a coluna "Filhos" mostraria menos do que existe, sem erro nenhum. Opcional porque respostas
  // antigas (e outros endpoints que devolvem Tenant) não trazem o campo.
  tenant_children?: { tenant_id: number; tenant_name: string }[]
  // E10 P1 — onboarding obrigatório. Flag DERIVADA NO BACKEND (/auth/me): true quando falta o
  // documento do escritório + telefone (tenant_onboarding_completed_at IS NULL OU usuário sem
  // telefone). O front só reflete — a decisão nunca é chumbada aqui. Opcional porque endpoints
  // antigos podem não devolver o campo (tratado como false = não pendente).
  onboarding_pending?: boolean
}

export interface AuthResponse {
  token: string
  user: User
  tenants: Tenant[]
}

export interface InviteToken {
  invite_id: string
  invite_token: string
  invite_tenant_id: number
  invite_url: string
  invite_expires_at: string
}

export interface TenantUser {
  user_id: number
  user_name: string
  user_email: string
  user_avatar_url: string | null
  user_email_verified: boolean
  tenant_user_role: 'admin' | 'normal' | 'agents_admin'
}

export interface LedgerEntry {
  id: string
  // B5.6 — o extrato passou a contar o desfecho do estorno. `refund_done` vem com amount 0:
  // e' marcador, nao lancamento (o saldo ja' saiu no refund_lock).
  type: 'deposit' | 'deduction' | 'refund_lock' | 'refund_unlock' | 'refund_done'
  amount: number
  description: string
  reference_id: string | null
  date: string
}

export interface SubscriptionEntry {
  sub_id: string
  reference_month: string
  amount: number
  status: 'pending' | 'paid'
  origin: 'online' | 'manual'
  date_creation: string
  date_paid: string | null
}

export interface AiCostByDay {
  date: string
  total_deduction: number
  count: number
}

export interface CreditBalance {
  balance: number
  tenant_credits: number
  total_deposited: number
  total_deducted: number
  ledger: LedgerEntry[]
  subscriptions: SubscriptionEntry[]
  ai_costs: AiCostByDay[]
}

export interface RelChildSummary {
  rel_id: string
  rel_name: string | null
  rel_description: string | null
  rel_external_id: string | null
  rel_is_blocked: boolean
  rel_credits: number
  rel_ai_cost_multiplier: number | null
  rel_ai_fixed_fee: number | null
  rel_subscription_fee: number | null
  rel_audit_match_threshold: number | null
  rel_audit_timeout_seconds: number | null
  rel_audit_item_price: number | null      // preço de REVENDA por produto auditado p/ este filho
  // E11 — overrides de cobrança pai→filho (revenda). null = usa o custo do pai / global.
  rel_download_monthly_fee: number | null
  rel_max_companies_included: number | null
  rel_extra_company_fee: number | null
  rel_included_downloads_per_company: number | null
  rel_extra_download_fee: number | null
  rel_activity_id: number | null
  rel_uf: string | null
  rel_activity_label: string | null
  child_tenant_id: number
  child_tenant_name: string
  child_tenant_logo_url: string | null
  credits_status: 'positive' | 'negative'
  subscription_status: 'paid' | 'overdue' | 'none'
}

export interface Activity {
  act_id: number | string
  act_state: string
  act_code: string
  act_subcode: string | null
  act_label: string | null
  act_description: string | null
  act_benefit_code: string | null
}

// Categoria de atividade (agrupamento de produto que a Empresa "é":
// atacadista, varejista, indústria, etc.). 6 valores fixos em activity_categories.
// NÃO confundir com Activity (perfil fiscal estadual) nem com company_regime (eixo ICMS).
export interface ActivityCategory {
  cat_id: number
  cat_code: string
  cat_label: string
}

// Fila de NCMs sem regra (leitura agregada de fiscal_audit_items) — área admin_master.
// NÃO é uma tabela/fila persistida; é um SELECT agregado por (UF, NCM).
export interface NcmTaxQueueRow {
  uf: string
  ncm: string
  ncm_fmt: string | null
  descricao_amostra: string | null
  qtd_itens: number
  tax_status: string // 'sem_regra' | 'uf_sem_bloco'
  last_seen: string | null
}

// De/para atividade ↔ categoria (tela editável admin_master).
export interface ActivityMapping {
  act_id: number
  act_code: string
  act_label: string | null
  act_category_id: number | null
  act_category_label: string | null
  act_kind: 'base' | 'benefit'
  ncm_count: number
}

export interface SystemSetting {
  setting_key: string
  setting_value: string
  setting_updated_at: string
}

export interface Agent {
  agents_id: number
  agents_name: string
  agents_description: string | null
  agents_is_global: boolean
  agents_is_close_agent: boolean
  agents_response_type: 'llm' | 'math'
  agents_min_chars: number | null
  agents_max_chars: number | null
  agents_data_type_description: string | null
  agents_data_to_report: string | null
  agents_extra_rules: string | null
  agents_response_set_data: string | null
  agents_response_api_payload_template: Record<string, unknown> | null
  agents_response_format_data: string | null
}

export interface AgentStep {
  steps_id: number
  steps_name: string
  steps_api_method: string
  steps_api_endpoint: string
  steps_api_headers: Record<string, unknown> | null
  steps_api_payload_template: Record<string, unknown> | null
  steps_pre_sql: string | null
  steps_pre_script: string | null
  steps_post_script: string | null
  steps_post_sql: string | null
  agent_steps_order: number
}

export interface AgentResponseVariable {
  arv_id: number
  arv_agent_id: number
  arv_variable_name: string
  arv_type: 'string' | 'number' | 'usd_to_brl' | 'json_flatten'
  arv_label: string
  arv_order: number
  arv_sanitize: boolean
}

export interface Conversation {
  conversation_id: number
  conversation_status: 'active' | 'closed' | 'archived'
  conversation_channel: 'whatsapp' | 'widget'
  conversation_last_message_at: string | null
  conversation_external_id: string | null
  contact_id: number | null
  contact_name: string
  contact_phone: string | null
  instance_name: string | null
  last_message: string | null
  last_message_sender: 'ai' | 'contact' | null
  unread_count: number
}

export interface Message {
  messages_id: number
  messages_sender: 'ai' | 'contact'
  messages_content: string
  message_status: string
  messages_date_creation: string
}

export interface Contact {
  contact_id: number
  contact_name: string
  nome_empresa: string | null
  telefone: string | null
  localizacao: string | null
  total_conversations: number
}

export interface Instance {
  instance_id: number
  instance_name: string
  instance_phone_number: string | null
  instance_status: 'active' | 'inactive' | 'blocked'
  instance_channel: 'whatsapp' | 'widget'
  instance_agent_selection_mode: 'fixed' | 'dynamic'
  instance_current_agent_id: number | null
  instance_conversation_timeout_minutes: number
  instance_only_auth: boolean
  instance_no_auth_message: string | null
  instance_date_creation: string
  agent_name: string | null
  // enriched from Evolution API
  evolution_state: string | null
  evolution_connected: boolean
}

export interface MasterUser {
  user_id: number
  user_name: string
  user_email: string
  user_is_master_admin: boolean
  user_avatar_url: string | null
}

// Empresa = cadastro fiscal (alvo da auditoria de NF-e). NÃO é tenant nem subtenant.
export interface Company {
  company_id: string
  company_codigo: string | null
  company_nome: string
  company_cnpj: string | null
  company_email: string | null
  company_endereco: string | null
  company_uf: string | null
  company_municipio: string | null
  company_ie: string | null
  company_regime: 'simples' | 'normal' | null
  // Eixo federal (IRPJ/CSLL) — cadastral. company_regime (ICMS) é derivado deste.
  company_regime_federal?: 'simples' | 'presumido' | 'real' | null
  company_activity_id: number | null
  company_activity_label: string | null
  // Categoria de atividade (activity_categories). Eixo separado do regime e da atividade fiscal.
  company_activity_cat_id: number | null
  company_activity_cat_label: string | null
  company_cnae_principal: string | null
  company_cnae_secundarios: string[]
  // Status das credenciais fiscais que vivem no Desktop local do contador.
  // A web NUNCA recebe os segredos — só estes booleanos, sincronizados pelo Desktop
  // (via API de integração → company_local_credentials). Sem sync ⇒ todos false.
  has_sefaz_usuario: boolean
  has_sefaz_senha: boolean
  has_cert_file: boolean
  has_cert_senha: boolean
  local_creds_synced_at: string | null
  cert_valid_until: string | null // validade do certificado A1 (reportada pelo Desktop)
  company_audit_match_threshold: number | null
  company_audit_timeout_seconds: number | null
  // E7 — ciclo de vida explícito (3 estados). company_is_active é mantido como espelho
  // (deprecado): status='active' <=> is_active=true. Fonte da verdade = company_status.
  company_status: 'active' | 'inactive' | 'archived'
  company_archived_at: string | null
  company_is_active: boolean
  company_created_at: string
  company_updated_at: string
}

// E7 — rótulo/variante do Badge por estado de ciclo de vida.
export const COMPANY_STATUS_META: Record<
  Company['company_status'],
  { label: string; badge: 'success' | 'neutral' | 'danger' }
> = {
  active: { label: 'Ativa', badge: 'success' },
  inactive: { label: 'Inativa', badge: 'neutral' },
  archived: { label: 'Arquivada', badge: 'danger' },
}

// Payload de create/update. As credenciais SEFAZ/certificado NÃO entram aqui — vivem no
// Desktop local do contador e seu status é sincronizado por fora (company_local_credentials).
export interface CompanyInput {
  company_codigo?: string | null
  company_nome: string
  company_cnpj?: string | null
  company_email?: string | null
  company_endereco?: string | null
  company_uf?: string | null
  company_municipio?: string | null
  company_ie?: string | null
  company_regime?: 'simples' | 'normal' | null
  company_activity_id?: number | null
  company_activity_cat_id?: number | null
  company_cnae_principal?: string | null
  company_cnae_secundarios?: string[]
}

// ---- Cobrança por produto auditado + Relatórios de produtos ----
// Ver PLANO_COBRANCA_PRODUTO_AUDITADO.md. Cobra-se 1× por (empresa × descrição-normalizada).
export type AuditChargeReason =
  | 'ok'
  | 'insufficient_tenant'    // tenant standalone sem saldo
  | 'insufficient_child'     // filho sem saldo de revenda (rel_credits)
  | 'insufficient_parent'    // pai (revenda) sem créditos → filho deve falar com o pai

export interface AuditChargePreview {
  new_count: number          // produtos ainda não auditados por esta empresa
  unit_price: number         // preço de revenda por item (o que o iniciador paga)
  unit_cost?: number         // custo (pai), quando cascata
  total: number              // new_count * unit_price
  payer_kind: 'tenant' | 'child_relationship'
  balance: number            // saldo da carteira do iniciador
  reason: AuditChargeReason
  sufficient: boolean
  company_nome?: string
}

// Resposta do upload: ok=true → auditoria criada; ok=false → bloqueada (sem débito/sem nota)
export interface AuditUploadResult {
  ok: boolean
  audit_id?: string
  qtd_itens?: number
  charged_count?: number
  total?: number
  reason?: AuditChargeReason
  needed?: number
  balance?: number
  message?: string
  /**
   * P6.7 — `ok: false` com `queued: true` NÃO é perda de trabalho: a auditoria ficou retida e
   * será cobrada e processada sozinha quando o crédito entrar. Antes desta mudança o backend
   * apagava a auditoria, e o `ok: false` significava mesmo "acabou, refaça".
   */
  queued?: boolean
}

// Espelho frouxo do item_tax_snapshot (ncm_tax_rules/Imendes) — estadual+federal.
// Catálogo de chaves/labels/format vive em ReviewView (ESTADUAL_GROUPS/FEDERAL_GROUPS).
export interface TaxSnapshotLike {
  estadual: Record<string, unknown> | null
  federal: Record<string, unknown> | null
}

export interface AuditedProduct {
  facp_id: string
  product_key: string
  product_label: string
  company_id: string
  company_nome: string | null
  first_charged_at: string
  charge_amount: number
  last_audit_id: string | null
  last_seen_at: string | null
  resolved_ncm: string | null
  ncm_source: string | null
  eval_category: string | null
  adequacao_pct: number | null
  // Perfil tributário apurado na auditoria (as ~62 colunas do NCM). Pode faltar em auditorias antigas.
  tax_snapshot?: TaxSnapshotLike | null
}

export interface ReportColumnConfig {
  key: string
  label: string
  visible: boolean
  order: number
}
export interface ReportViewConfig {
  filters: Record<string, unknown>
  sort?: { key: string; dir: 'asc' | 'desc' } | null
  columns: ReportColumnConfig[]
}
export interface SavedReportView {
  view_id: string
  view_name: string
  view_report_key: string
  view_config: ReportViewConfig
  view_created_by: number | null
  view_created_at: string
  view_updated_at: string
}

// Tentativa de auditoria de um filho bloqueada por falta de crédito do PAI (modal grave)
export interface AuditCreditAlert {
  acbe_id: string
  child_tenant_id: number
  child_tenant_name: string | null
  company_id: string | null
  company_nome: string | null
  reason: 'insufficient_parent' | 'insufficient_child'
  needed: number | null
  balance: number | null
  created_at: string
}

// ---- Download de NF-e (aba "Baixar notas" da empresa) ----
// Contrato compartilhado com o Desktop — ver UPGRADE-COMPARTILHADO.md §7-P1.
export type NfDownloadKind = 'now' | 'schedule'
export type NfDownloadMethod = 'certificado' | 'sefaz' | 'nfse'
// `cancelando` (DT-24.4): o contador pediu para parar um download EM CURSO. Nao e' terminal --
// o Desktop ainda precisa parar de verdade e confirmar. Marcar 'cancelado' aqui faria a tela
// mentir enquanto a SEFAZ continua montando o pacote.
export type NfDownloadStatus =
  | 'pendente'
  | 'em_execucao'
  | 'cancelando'
  | 'concluido'
  /** Veio parte: notas chegaram e um pedaço do período faltou. Nem sucesso, nem fracasso. */
  | 'parcial'
  | 'falhou'
  | 'cancelado'
export type NfSituacao = 'autorizadas' | 'canceladas' | 'autorizadas_canceladas'
export type NfModelo = '55' | '65' | '57' | '55_65'
// As 3 primeiras sao as opcoes atuais (DT-08 fase 4, iguais as do Desktop); as 4 seguintes sao
// LEGADO — agendamentos criados antes continuam com elas e o banco segue aceitando.
export type NfPeriodo =
  | 'mes_anterior' | 'mes_atual_ate_dia' | 'mes_anterior_e_atual'
  | 'mes_atual' | 'ultimos_15dias' | 'ultimos_7dias' | 'ultimas_24h'

export interface NfDownloadRequest {
  request_id: string
  company_id: string
  company_nome: string | null
  kind: NfDownloadKind
  name: string | null
  method: NfDownloadMethod
  status: NfDownloadStatus
  // baixar agora
  date_start: string | null
  date_end: string | null
  situacao: NfSituacao | null
  modelo: NfModelo | null
  // agendamento
  days_of_month: number[]
  run_time: string | null
  periodo: NfPeriodo | null
  prev_month_check: boolean
  is_active: boolean
  last_run_status: string | null
  last_run_at: string | null
  // resultado (reportado pelo Desktop)
  result_count: number | null
  /**
   * Quando `status === 'parcial'`: as janelas que faltaram, em
   * `AAAA-MM-DD..AAAA-MM-DD` separadas por `;`. É formato de MÁQUINA — vira `data_inicial` de um
   * pedido novo —, então a tela formata antes de mostrar, nunca imprime cru.
   */
  periodos_faltando?: string | null
  /**
   * Mensagem CRUA do Downloader ("Pesquisar retornou 400"). Texto técnico: **não vai na célula
   * nem no toast** — o que ele lê ali são `error_title`/`error_hint`, derivados desta pelo backend
   * (`GLOSSARIO_ERROS_DOWNLOAD.md`). Fica disponível sob demanda em "Detalhes do erro", copiável,
   * para o contador mandar ao suporte.
   */
  result_message: string | null
  executed_at: string | null
  // Glossário de erros — preenchidos pelo backend só quando `status === 'falhou'`.
  // Pedidos anteriores a 21/09/2026 não têm; a UI cai num texto genérico nesse caso.
  error_code?: string | null
  error_title?: string | null
  error_hint?: string | null
  error_blame?: 'usuario' | 'sefaz' | 'sistema' | null
  // DT-12.2/12.3 — etapa atual enquanto em_execucao (some no terminal). progress_current/total = "N de M".
  progress_message?: string | null
  progress_current?: number | null
  progress_total?: number | null
  /** Quando o progresso começou — base do ritmo e do tempo restante. Ausente em pedidos antigos. */
  progress_started_at?: string | null
  created_at: string
  updated_at: string
}

// ---- Arquivos XML (espelho dos arquivos que vivem no Desktop) ----
export type NfFileAuditStatus = 'none' | 'requested' | 'sent' | 'done' | 'failed'
export interface NfFile {
  file_id: string
  company_id: string
  chave: string
  filename: string | null
  emitente: string | null
  valor: number | null
  situacao: string | null // autorizada | cancelada | denegada | inutilizada (reportado pelo Desktop)
  doc_date: string | null
  modelo: string | null
  audit_status: NfFileAuditStatus
  audit_id: string | null
  last_sync_at: string | null
  created_at: string
}
