import { NextRequest, NextResponse } from 'next/server'
import {
  NOME_COOKIE,
  ROTAS_QUE_EMITEM_SESSAO,
  ROTAS_QUE_ENCERRAM_SESSAO,
  opcoesCookie,
  pareceJwt,
  separarToken,
} from '@/lib/session-cookie'
import {
  ROTAS_AUDITORIA_COM_METODO,
  esconderMetodoAuditoria,
} from '@/lib/audit-method-strip'

const N8N_BASE = process.env.N8N_INTERNAL_URL || 'https://n8n.example.com/webhook'

// O4.4b — modo manutenção (503 do sistema inteiro). A flag mora no `system_settings` (fonte da verdade
// no backend) e sai pública no `/system-config`. Cacheamos 15s para não ler o setting a cada request, e
// falhamos ABERTO (um erro na checagem NÃO pode derrubar o app). As rotas de auth/config/toggle passam
// livres, para o master conseguir logar e DESLIGAR a manutenção mesmo com ela ligada.
// O4.4c/d acrescentou signup/credits no MESMO fetch: o `/system-config` já traz os três flags, então
// uma leitura só (cache 15s) serve à manutenção e aos dois bloqueios. Fail-open em todos: erro na
// checagem mantém o último estado e nunca tranca ninguém fora.
let _sys = { maint: { ativo: false, mensagem: '' }, signupBlocked: false, creditsBlocked: false, ts: 0 }
async function estadoSistema() {
  const agora = Date.now()
  // Cache ASSIMÉTRICO, e a assimetria é o ponto:
  //  - sistema NORMAL (é o caso 99,9% do tempo) → 5 min. Ninguém liga manutenção sem planejar,
  //    e demorar alguns minutos para ela pegar não machuca ninguém;
  //  - manutenção/bloqueio ATIVO → 15 s. Aqui a pressa é o contrário: gente trancada do lado de
  //    fora esperando você DESLIGAR. Um cache longo transformaria "já desliguei" em 5 minutos de
  //    telefone tocando.
  // Com TTL fixo de 60s eram ~2 leituras/min (uma por instância da Vercel, cada uma com a sua
  // memória). Com 5 min isso cai para ~0,4/min sem custo nenhum no caso que importa.
  const bloqueado = _sys.maint.ativo || _sys.signupBlocked || _sys.creditsBlocked
  const validade = bloqueado ? 15000 : 300000
  if (agora - _sys.ts < validade) return _sys
  try {
    const key = process.env.N8N_FISCAL_AUDIT_LIST_KEY
    // Duas camadas de cache, e as duas são necessárias:
    //  - o `_sys` acima vive na MEMÓRIA DA INSTÂNCIA. Na Vercel há várias, cada uma com a sua, e
    //    instância nova nasce com o cache vazio — por isso ele sozinho quase não segurava nada;
    //  - o `revalidate` usa o Data Cache, que é COMPARTILHADO. É ele que faz a leitura valer para
    //    todas as instâncias.
    // Medido em 28/09: `system-config` era o flow mais executado do n8n (2,9/min) sem ninguém ter
    // mexido em configuração nenhuma — era uma leitura por requisição que passava pelo proxy.
    //
    // O custo de atrasar: ligar a manutenção pode levar até 1 min para pegar em todo mundo. É
    // janela planejada, não emergência — e o `fail-open` abaixo já diz que disponibilidade vale
    // mais que rigor aqui.
    const res = await fetch(`${N8N_BASE}/system-config`, {
      headers: key ? { 'X-API-Key': key } : {},
      next: { revalidate: 300 },
    })
    const j = await res.json()
    _sys = {
      maint: { ativo: !!j?.maintenance?.ativo, mensagem: j?.maintenance?.mensagem || '' },
      signupBlocked: !!j?.signup?.blocked,
      creditsBlocked: !!j?.credits?.blocked,
      ts: agora,
    }
  } catch {
    _sys = { ..._sys, ts: agora } // fail-open: mantém o último valor conhecido, não bloqueia
  }
  return _sys
}
async function modoManutencao(): Promise<{ ativo: boolean; mensagem: string }> {
  return (await estadoSistema()).maint
}
const BYPASS_MANUTENCAO = new Set([
  'system-config', 'master-settings',
  'auth/login', 'auth/logout', 'auth/me', 'auth/register', 'auth/register-client',
  'auth/forgot-password', 'auth/reset-password', 'auth/verify-email', 'auth/resend-verification',
  'auth/ws-ticket', 'auth/google', 'auth/google/callback', 'nav/badges',
])

// O4.4b — durante a manutenção o MASTER continua usando o sistema normalmente; só o usuário comum é
// bloqueado. O token de sessão é opaco (não dá p/ decodificar aqui), então perguntamos ao n8n (auth/me)
// se ele é de master — cacheado 30s por token. Falha na checagem NÃO bloqueia (fail-open: disponibilidade
// acima de rigor, coerente com o resto do gate; a manutenção é janela planejada, não controle de acesso).
const _masterCache = new Map<string, { master: boolean; ts: number }>()
async function tokenEhMaster(auth: string): Promise<boolean> {
  if (!auth) return false
  const c = _masterCache.get(auth)
  if (c && Date.now() - c.ts < 30000) return c.master
  try {
    const res = await fetch(`${N8N_BASE}/auth/me`, {
      headers: { authorization: auth, 'X-API-Key': process.env.N8N_AUTH_ME_KEY || '' },
      cache: 'no-store',
    })
    const j = await res.json()
    const master = !!(j?.user?.user_is_master_admin ?? j?.user_is_master_admin)
    _masterCache.set(auth, { master, ts: Date.now() })
    return master
  } catch {
    return true // fail-open: sem conseguir checar, não bloqueia
  }
}

// Variante FAIL-CLOSED do check de master, para esconder dado sigiloso (o método de obtenção do NCM).
// Aqui a dúvida pesa para o lado seguro: se não dá para confirmar que é master, tratamos como NÃO
// master e escondemos. Compartilha o mesmo cache de 30s do `tokenEhMaster` (uma leitura serve aos
// dois). O custo de falhar fechado é o admin perder a coluna "Regra" por alguns segundos num erro de
// rede — aceitável perto de vazar o método para um usuário comum.
async function tokenEhMasterEstrito(auth: string): Promise<boolean> {
  if (!auth) return false
  const c = _masterCache.get(auth)
  if (c && Date.now() - c.ts < 30000) return c.master
  try {
    const res = await fetch(`${N8N_BASE}/auth/me`, {
      headers: { authorization: auth, 'X-API-Key': process.env.N8N_AUTH_ME_KEY || '' },
      cache: 'no-store',
    })
    const j = await res.json()
    const master = !!(j?.user?.user_is_master_admin ?? j?.user_is_master_admin)
    _masterCache.set(auth, { master, ts: Date.now() })
    return master
  } catch {
    return false // fail-CLOSED: na dúvida, esconde o método.
  }
}

async function proxy(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const { path } = await params
    const targetPath = path.join('/')
    const search = req.nextUrl.search
    const target = `${N8N_BASE}/${targetPath}${search}`

    const headers: Record<string, string> = {}
    req.headers.forEach((value, key) => {
      if (!['host', 'connection', 'transfer-encoding', 'accept-encoding', 'content-length'].includes(key)) {
        headers[key] = value
      }
    })

    // A2.7 — a sessão vive num cookie HttpOnly, que o JS do navegador NÃO consegue ler. Aqui ela
    // volta a ser um `Authorization` para o N8N, que não muda em nada: para ele continua sendo um
    // Bearer como sempre foi.
    //
    // O header explícito ainda tem precedência — é o que mantém funcionando a aba que já estava
    // aberta com o token no localStorage durante o deploy, e o retorno do OAuth. Ele some quando
    // ninguém mais mandar (o front já não manda).
    if (!headers['authorization']) {
      const doCookie = req.cookies.get(NOME_COOKIE)?.value
      if (doCookie) headers['authorization'] = `Bearer ${doCookie}`
    }

    // Inject webhook-level X-API-Key for protected endpoints
    const apiKeyMap: Record<string, string | undefined> = {
      'auth/login':                    process.env.N8N_AUTH_LOGIN_KEY,
      'auth/logout':                   process.env.N8N_AUTH_LOGOUT_KEY,
      'auth/me':                       process.env.N8N_AUTH_ME_KEY,
      'auth/register':                 process.env.N8N_AUTH_REGISTER_KEY,
      'auth/register-client':          process.env.N8N_AUTH_REGISTER_CLIENT_KEY,
      'auth/change-password':          process.env.N8N_AUTH_CHANGE_PASSWORD_KEY,
      'auth/forgot-password':          process.env.N8N_AUTH_FORGOT_PASSWORD_KEY,
      'auth/reset-password':           process.env.N8N_AUTH_RESET_PASSWORD_KEY,
      'auth/verify-email':             process.env.N8N_AUTH_VERIFY_EMAIL_KEY,
      'auth/resend-verification':      process.env.N8N_AUTH_RESEND_VERIFICATION_KEY,
      'auth/delete-account':           process.env.N8N_AUTH_DELETE_ACCOUNT_KEY,
      // ⚠️ 2026-09-01 — trocado de `N8N_SYSTEM_CONFIG_KEY` para a chave do List.
      // A credencial `API-System-Config-v2` do flow no N8N NÃO RESOLVE mais em runtime: o
      // webhook devolvia 500 "No authentication data defined on node!". Provado com um flow
      // descartável criado do zero usando SÓ aquela credencial — falhou igual, então não era
      // o flow, era a credencial.
      // O endpoint estava quebrado sem ninguém notar porque as 5 telas que o chamam usam
      // `.catch(() => {})` — o único sintoma era o link dos Termos sumir.
      'system-config':                 process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // O4.4c/d — filas de espera (reusam a credencial header-auth do List; sem env nova na Vercel).
      // signup-waitlist é PÚBLICA (chamada da tela de cadastro, sem token); as outras validam token/master
      // dentro do flow.
      'signup-waitlist':               process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'credits-waitlist':              process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'waitlist-list':                 process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'waitlist-action':               process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'agents-list':                   process.env.N8N_AGENTS_LIST_KEY,
      'agents-create':                 process.env.N8N_AGENTS_CREATE_KEY,
      'agents-update':                 process.env.N8N_AGENTS_UPDATE_KEY,
      'agents-delete':                 process.env.N8N_AGENTS_DELETE_KEY,
      'steps-list':                    process.env.N8N_STEPS_LIST_KEY,
      'steps-upsert':                  process.env.N8N_STEPS_UPSERT_KEY,
      'steps-reorder':                 process.env.N8N_STEPS_REORDER_KEY,
      'arv-list':                      process.env.N8N_ARV_LIST_KEY,
      'arv-upsert':                    process.env.N8N_ARV_UPSERT_KEY,
      'instances-list':                process.env.N8N_INSTANCES_LIST_KEY,
      'instances-create':              process.env.N8N_INSTANCES_CREATE_KEY,
      'instances-update':              process.env.N8N_INSTANCES_UPDATE_KEY,
      'instances-delete':              process.env.N8N_INSTANCES_DELETE_KEY,
      'instances-status':              process.env.N8N_INSTANCES_STATUS_KEY,
      'instances-qrcode':              process.env.N8N_INSTANCES_QRCODE_KEY,
      'authphones-list':               process.env.N8N_AUTHPHONES_LIST_KEY,
      'authphones-create':             process.env.N8N_AUTHPHONES_CREATE_KEY,
      'authphones-delete':             process.env.N8N_AUTHPHONES_DELETE_KEY,
      'conversations-list':            process.env.N8N_CONVERSATIONS_LIST_KEY,
      'tenants-list':                  process.env.N8N_TENANTS_LIST_KEY,
      'tenants-create':                process.env.N8N_TENANTS_CREATE_KEY,
      'tenants-update':                process.env.N8N_TENANTS_UPDATE_KEY,
      'tenants-archive':               process.env.N8N_TENANTS_ARCHIVE_KEY,
      'tenants-unarchive':             process.env.N8N_TENANTS_UNARCHIVE_KEY,
      'tenants-block':                 process.env.N8N_TENANTS_BLOCK_KEY,
      'tenants-self-create':           process.env.N8N_TENANTS_SELF_CREATE_KEY,
      'tenants-self-update':           process.env.N8N_TENANTS_SELF_UPDATE_KEY,
      // E10 — onboarding obrigatório (doc+telefone). Reusa a chave do self-update (mesma família
      // de escrita do tenant; o portão de posse + gate de admin vivem no flow) => sem env nova.
      'tenant-onboarding':             process.env.N8N_TENANTS_SELF_UPDATE_KEY,
      'tenants-list-children':         process.env.N8N_TENANTS_LIST_CHILDREN_KEY,
      'tenants-update-child':          process.env.N8N_TENANTS_UPDATE_CHILD_KEY,
      'tenants-child-credits':         process.env.N8N_TENANTS_CHILD_CREDITS_KEY,
      'tenants-child-subscriptions':   process.env.N8N_TENANTS_CHILD_SUBSCRIPTIONS_KEY,
      'tenants-relationships-create':  process.env.N8N_TENANTS_RELATIONSHIPS_CREATE_KEY,
      'tenants-relationships-delete':  process.env.N8N_TENANTS_RELATIONSHIPS_DELETE_KEY,
      'tenants-rates':                 process.env.N8N_TENANTS_RATES_KEY,
      'tenants-children-flag':         process.env.N8N_TENANTS_CHILDREN_FLAG_KEY,
      'activities-list':               process.env.N8N_ACTIVITIES_LIST_KEY,
      'activity-category-list':        process.env.N8N_ACTIVITY_CATEGORY_LIST_KEY,
      'activities-mapping-list':       process.env.N8N_ACTIVITIES_MAPPING_LIST_KEY,
      'activity-category-update':      process.env.N8N_ACTIVITY_CATEGORY_UPDATE_KEY,
      'ncm-tax-queue-list':            process.env.N8N_NCM_TAX_QUEUE_LIST_KEY,
      'companies-list':                process.env.N8N_COMPANIES_LIST_KEY,
      'companies-get':                 process.env.N8N_COMPANIES_GET_KEY,
      'companies-create':              process.env.N8N_COMPANIES_CREATE_KEY,
      // E5 — cadastro em massa (CSV). Reusa a chave do create (mesma família de escrita de
      // empresa; o webhook é auth=none e quem autoriza é o portão de posse dentro do flow),
      // então não precisa de env nova na Vercel. Também entra em EXIGEM_AUTHORIZATION abaixo.
      'companies-bulk-create':         process.env.N8N_COMPANIES_CREATE_KEY,
      'companies-update':              process.env.N8N_COMPANIES_UPDATE_KEY,
      'companies-delete':              process.env.N8N_COMPANIES_DELETE_KEY,
      // E7 — ciclo de vida da empresa (arquivar/inativar/reativar + hard delete). Webhooks são
      // auth=none (como companies-delete); o portão de posse vive no flow. Reusam a chave do delete
      // (mesma família de escrita) => sem env nova na Vercel. Também entram em EXIGEM_AUTHORIZATION.
      'companies-set-status':          process.env.N8N_COMPANIES_DELETE_KEY,
      'companies-hard-delete':         process.env.N8N_COMPANIES_DELETE_KEY,
      // F7 — enriquecimento por CNPJ (BrasilAPI via flow); reusa a chave do List (mesmo header-auth).
      // A2.6b — ticket efêmero do handshake do WS. Reusa a chave compartilhada de propósito:
      // a rota é read-ish (emite credencial de 60s para quem JÁ tem sessão) e assim não exige
      // env nova na Vercel. O flow valida a sessão por conta própria.
      'auth/ws-ticket':                process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // U7.4 — busca de CEP (com cache no banco). Reusa a chave compartilhada, como o
      // `cnpj-lookup`: é consulta de dado público, sem env nova.
      'cep-lookup':                    process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'cnpj-lookup':                   process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'sintegra-go/lookup':            process.env.N8N_FISCAL_AUDIT_LIST_KEY,  // E4 — IE por CNPJ (só GO)
      'nf-downloads-create':           process.env.N8N_NF_DOWNLOADS_CREATE_KEY,
      'nf-schedules-create':           process.env.N8N_NF_SCHEDULES_CREATE_KEY,
      // (WEB-04, 30/09) `nf-files-list` e `nf-files-request-audit` SAIRAM: os flows estao
      // desligados desde a WEB-03 e o unico componente que as chamava (ArquivosTab) foi
      // removido junto. Rota orfa continua sendo superficie de ataque — regra da casa.
      'nf-downloads-list':             process.env.N8N_NF_DOWNLOADS_LIST_KEY,
      'nf-downloads-cancel':           process.env.N8N_NF_DOWNLOADS_CANCEL_KEY,
      'nf-schedules-toggle':           process.env.N8N_NF_SCHEDULES_TOGGLE_KEY,
      // DT-20 — excluir agendamento. Mesma família do toggle (mesma credencial header-auth do
      // n8n), então reusa a chave em vez de pedir uma env nova na Vercel.
      'nf-schedules-delete':           process.env.N8N_NF_SCHEDULES_TOGGLE_KEY,
      // (CAT-06) O catalogo de produtos da empresa. A web nao guarda essa lista: o flow pergunta
      // ao Desktop e cruza com o que ja foi pago. Reusa a chave do Fiscal-Audit-List (mesma
      // credencial header-auth no n8n) para nao precisar de env nova na Vercel.
      'catalog-products-list':         process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // Pendencias do contador (contrato da sessao do motor, 01/10). Quando o nome do produto
      // nao decide o NCM, o produto vira pergunta para o contador responder. Leitura reusa a
      // chave do Fiscal-Audit-List; a resposta reusa a do Choose-NCM, porque e' a mesma acao
      // (o contador escolhendo um NCM) -- nenhuma env nova na Vercel.
      'pendencias-list':               process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'pendencias-responder':          process.env.N8N_FISCAL_AUDIT_CHOOSE_NCM_KEY,
      // O "olhinho" da auditoria por catalogo: o que a loja DECLARA na nota x o que o motor
      // APUROU. Read-only, mesma chave do List.
      'catalogo-confronto-item':       process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // (CAT-07) Mandar para a auditoria os produtos escolhidos no catalogo. E' o UNICO momento
      // em que produto sobe para a web -- e o que sobe e' exatamente o que esta sendo pago.
      'catalog-audit-selected':        process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // (CAT-11) A selecao que o Desktop mandou a web confirmar. So' LEITURA daqui: quem grava
      // e' o app, pelo relay m2m da Api.
      'catalog-selection-get':         process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // Painel de saude dos downloads (so master). Vigia o captcha -- que e servico TERCEIRO --
      // e os "sucessos vazios", que sao falhas disfarcadas e nao aparecem como erro em lugar nenhum.
      'downloads-health':              process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'users-list':                    process.env.N8N_USERS_LIST_KEY,
      'users-update-role':             process.env.N8N_USERS_UPDATE_ROLE_KEY,
      'users-remove':                  process.env.N8N_USERS_REMOVE_KEY,
      'master-users':                  process.env.N8N_MASTER_USERS_KEY,
      'localdb-list':                  process.env.N8N_LOCALDB_LIST_KEY,
      'localdb-create':                process.env.N8N_LOCALDB_CREATE_KEY,
      'localdb-update':                process.env.N8N_LOCALDB_UPDATE_KEY,
      'localdb-delete':                process.env.N8N_LOCALDB_DELETE_KEY,
      'credits/balance':               process.env.N8N_CREDITS_BALANCE_KEY,
      'credits-manual':                process.env.N8N_CREDITS_MANUAL_KEY,
      'payments/create':               process.env.N8N_PAYMENTS_CREATE_KEY,
      'tenants/mp-keys':               process.env.N8N_TENANTS_MP_KEYS_KEY,
      'tenants/mp-keys/status':        process.env.N8N_TENANTS_MP_KEYS_STATUS_KEY,
      'master-settings':               process.env.N8N_MASTER_SETTINGS_KEY,
      // v5 #8 — promoção para regra global (só master). O flow foi criado com a MESMA credencial
      // do Master-Settings => sem env nova na Vercel. Quem decide e grava é a função do banco.
      'master-promocao-ncm':           process.env.N8N_MASTER_SETTINGS_KEY,
      'invites-generate':              process.env.N8N_INVITES_GENERATE_KEY,
      'invites-generate-client':       process.env.N8N_INVITES_GENERATE_CLIENT_KEY,
      'subscriptions-list':            process.env.N8N_SUBSCRIPTIONS_LIST_KEY,
      'subscriptions-pay':             process.env.N8N_SUBSCRIPTIONS_PAY_KEY,
      'device/tenant-exists':          process.env.N8N_DEVICE_TENANT_EXISTS_KEY,
      'fiscal-audit/upload':           process.env.N8N_FISCAL_AUDIT_UPLOAD_KEY,
      // AUDCSV — Auditoria por planilha (CSV). Reusa a MESMA credencial header-auth do Upload-XML
      // (o flow foi clonado dela) => sem env nova na Vercel. A auditoria/cobrança vive no flow.
      'fiscal-audit/upload-csv':       process.env.N8N_FISCAL_AUDIT_UPLOAD_KEY,
      'fiscal-audit/list':             process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // G8.1 programa de indicação — mesma credencial header-auth do List (sem env nova na
      // Vercel). A chave aqui é só o gateway: quem autoriza é o JWT + o portão `if-owned` no
      // flow, e o tenant sai do token. Mandar tenant_id no corpo do attach não muda nada.
      'referral/me':                   process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'referral/attach':               process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // P6.2 avisos — read-only, reusa a credencial/chave do List (mesmo header-auth no N8N),
      // então não precisa de env nova na Vercel.
      'news/list':                     process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'news/upsert':                   process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'news/read-all':                 process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // P6.1 suporte — mesma credencial header-auth; quem autoriza de verdade é o portão de
      // posse dentro de cada flow (a chave aqui é só o gateway).
      'support/list':                  process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'support/create':                process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'support/reply':                 process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'support/messages':              process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'support/close':                 process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // P6.3 academia — mesma credencial header-auth; quem autoriza é o portão dentro do flow
      'academy/list':                  process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'academy/progress':              process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'academy/module-upsert':         process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'academy/video-upsert':          process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // E6 — exclusão de aviso/módulo/aula (hard delete). Webhooks auth=none; o portão de posse +
      // gate de admin vivem no flow. Reusam a chave do List (mesma família read/write) => sem env nova.
      'news/delete':                   process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'academy/module-delete':         process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'academy/video-delete':          process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // L3.3 — exportação DSAR (LGPD art. 18). É um DUMP: o flow exige admin do próprio
      // tenant (ou master) e cada seção filtra por tenant. Segredo nenhum sai.
      'dsar/export':                   process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // L3.3b — exclusão granular (art.18 VI). Reusa a chave do List (o webhook é auth=none e a
      // segurança de verdade é o portão de posse dentro do flow: validate-token → check-access → delete
      // escopado no resolved_tenant_id). Preserva `tenant_credit_ledger` (dinheiro) e `ncm_token_freq`
      // (aprendizado) — tabelas separadas, fora do cascade de auditoria/empresa.
      'dsar/delete':                   process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // F1.11b (2026-08-27) — SAIRAM daqui: 'contacts-list' e 'fiscal-audit/seed-supabase'.
      // Os dois flows estavam INATIVOS no n8n, então a rota já respondia 404 — o proxy só
      // mantinha a ilusão de que existiam. Rota que deixou de ser usada sai dos 3 lugares.
      // U7.6b — contadores da navegação, numa consulta só. Tudo vem do token.
      'nav/badges':                    process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // U7.2b — busca de conteúdo da paleta (Ctrl+K). Read-only; cada ramo da query filtra
      // por tenant. Estar na allowlist só significa que o navegador alcança.
      'search/content':                process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // P6.6b — marcar conta de teste com um clique, direto na lista. Endpoint DEDICADO:
      // reusar o `tenants-update` apagaria nome/logo/mensagem, que ele reescreve inteiros.
      'tenants-test-flag':             process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // P6.5 painel do master — read-only; reusa a credencial/chave do List. Quem pode ver
      // é decidido DENTRO do flow (flag de master vindo do token): são os números do negócio.
      'master/dashboard':              process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // E13 painel de custo e lucro — mesmo arranjo do P6.5: read-only, reusa a chave do List
      // (sem env nova na Vercel). O portão de verdade é o `if-master` DENTRO do flow, que
      // corta com 403 antes de qualquer leitura — este endpoint enxerga o financeiro de
      // TODOS os tenants. Estar aqui só significa que o navegador alcança a rota.
      'master/cost-profit':            process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // E17 — Logs apps desktop (master). Reusam a credencial do List; o portão é o `if-master` dos
      // dois flows, que corta com 403 antes de chamar a Api.
      'master/desktop-connections':    process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // (POR-05/06) Fila de pedidos de "porquê" e as duas ações do admin. Os 3 flows têm portão
      // MASTER ESTRITO (if-master-admin) — estar aqui só dá alcance ao navegador, não permissão.
      'admin/porque-pedidos':          process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'admin/porque-responder':        process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'admin/porque-descartar':        process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'master/desktop-logs':           process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // E16 painel de suporte do master — auditorias de TODOS os tenants, read-only, paginado.
      // Mesmo arranjo do P6.5/E13: reusa a chave do List (sem env nova). O portão NÃO é um nó
      // `if`: é o `user_is_master_admin` do TOKEN entrando como $1 e gateando as CTEs de dados —
      // sem o flag a consulta não devolve uma linha. Estar aqui só dá alcance ao navegador.
      'master/audits-all':             process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // DT-26 saldo de créditos — read-only (incluídas/usadas/preço unitário) para a tela de
      // compra. Só enxerga o tenant do TOKEN; o tenant_id do corpo não escolhe quem é lido.
      'credits/info':                  process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // B5.6 estornos — reusam a credencial/chave do List (sem env nova na Vercel).
      // Quem pode o quê é decidido DENTRO do flow: `decide`/`execute` exigem master vindo
      // do token, não do corpo. Estar na allowlist só significa que o navegador alcança.
      'refunds/create':                process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'refunds/list':                  process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'refunds/cancel':                process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'refunds/decide':                process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'refunds/execute':               process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // B5.5 pricing — read-only; reusa a credencial/chave do List (sem env nova na Vercel).
      // Só devolve o preço do tenant do TOKEN: o tenant_id do corpo é ignorado pela query.
      'billing/pricing':               process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // F2.1 dashboard — reusa a credencial/chave do List (mesmo header-auth no N8N).
      'fiscal-audit/divergence-summary': process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'fiscal-audit/get':              process.env.N8N_FISCAL_AUDIT_GET_KEY,
      // PESQPROD — Pesquisar Produto (consulta individual). Suggest/precheck read-only e consulta
      // (escrita+cobrança) reusam a credencial header-auth do List (a chave é só gateway; a posse
      // vive no flow) => sem env nova na Vercel. consulta também entra em EXIGEM_AUTHORIZATION.
      'produtos/suggest':              process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'produtos/consulta-precheck':    process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'produtos/consulta':             process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'fiscal-audit/review':           process.env.N8N_FISCAL_AUDIT_REVIEW_KEY,
      // (POR-04) Pedido de "porquê" do NCM. Reusa a credencial da família fiscal-audit — o flow
      // novo usa a MESMA credencial header-auth do review, então não há env nova na Vercel.
      // Quem decide se pode continua sendo o flow: posse do item pelo tenant do TOKEN, 403 antes
      // de gravar. Estar aqui só significa que o navegador alcança a rota.
      'fiscal-audit/porque-solicitar': process.env.N8N_FISCAL_AUDIT_REVIEW_KEY,
      'fiscal-audit/choose-ncm':       process.env.N8N_FISCAL_AUDIT_CHOOSE_NCM_KEY,
      // F1.8h — 'fiscal-audit/evaluate-item' SAIU da allowlist em 2026-08-19.
      // E' endpoint INTERNO: o unico chamador legitimo e' o no fire_evaluations do
      // API-Fiscal-Audit-Upload-XML (N8N->N8N, chave propria). O front nunca o chamou.
      // Publicado aqui, qualquer sessao do navegador reavaliava item de auditoria alheia
      // (sobrescrevia resultado, disparava Grok/custo, alimentava o learned com dado de
      // outro tenant). Fora do apiKeyMap, o path cai no 404 da allowlist abaixo.
      'fiscal-audit/progress':         process.env.N8N_FISCAL_AUDIT_PROGRESS_KEY,
      'fiscal-audit/finalize':         process.env.N8N_FISCAL_AUDIT_FINALIZE_KEY,
      'fiscal-audit/apply-scenario':   process.env.N8N_FISCAL_AUDIT_APPLY_SCENARIO_KEY,
      // F1.1 — "Ignorar no relatório"; reusa a chave do List (mesmo header-auth no N8N).
      'fiscal-audit/ignore':           process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'admin/rejected-items':          process.env.N8N_ADMIN_REJECTED_ITEMS_KEY,
      // Cobrança por produto auditado + relatórios de produtos
      // Precheck do upload é read-only (preview_audit_charge é STABLE): reusa a credencial/chave
      // do List no N8N (API-Fiscal-Audit-List), evitando uma env nova na Vercel.
      'fiscal-audit/upload-precheck':  process.env.N8N_FISCAL_AUDIT_UPLOAD_PRECHECK_KEY
                                       ?? process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      // AUDCSV — precheck da planilha (read-only, mesma credencial List do precheck XML).
      'fiscal-audit/upload-csv-precheck': process.env.N8N_FISCAL_AUDIT_UPLOAD_PRECHECK_KEY
                                       ?? process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'audit-products/by-company':     process.env.N8N_AUDIT_PRODUCTS_BY_COMPANY_KEY,
      'audit-products/report':         process.env.N8N_AUDIT_PRODUCTS_REPORT_KEY,
      'audit-products/views-list':     process.env.N8N_AUDIT_PRODUCTS_VIEWS_LIST_KEY,
      'audit-products/views-save':     process.env.N8N_AUDIT_PRODUCTS_VIEWS_SAVE_KEY,
      'audit-products/views-delete':   process.env.N8N_AUDIT_PRODUCTS_VIEWS_DELETE_KEY,
      'audit-products/credit-alerts':      process.env.N8N_AUDIT_PRODUCTS_CREDIT_ALERTS_KEY,
      'audit-products/credit-alerts-ack':  process.env.N8N_AUDIT_PRODUCTS_CREDIT_ALERTS_ACK_KEY,
      // Cobrança/mensalidade + whitelabel visual
      'billing/plan-status':               process.env.N8N_BILLING_PLAN_STATUS_KEY,
      'billing/set-addon':                 process.env.N8N_BILLING_SET_ADDON_KEY,
      'billing/enforcement-status':        process.env.N8N_BILLING_ENFORCEMENT_STATUS_KEY,
      // E9 F1 — estado da conta (trial/ativo/expirado/bloqueado), derivado no backend
      // (public.account_state). Read-only: reusa a chave do List (sem env nova na Vercel);
      // o portão de posse (check-tenant-access) vive no flow, como o enforcement-status.
      'account/status':                    process.env.N8N_FISCAL_AUDIT_LIST_KEY,
      'tenant-branding':                   process.env.N8N_TENANT_BRANDING_KEY,
    }
    const endpointKey = apiKeyMap[targetPath]
    if (endpointKey) headers['X-API-Key'] = endpointKey

    // Allowlist: o proxy só repassa paths conhecidos (apiKeyMap + OAuth do Google).
    // Qualquer outro path → 404, para o proxy NÃO ser um relay aberto pra webhooks internos/de teste do N8N.
    const ALLOWLIST = new Set([...Object.keys(apiKeyMap), 'auth/google', 'auth/google/callback'])
    if (!ALLOWLIST.has(targetPath)) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }

    // O4.4b — em manutenção, tudo que não é auth/config/toggle responde 503 PARA USUÁRIO COMUM. O MASTER
    // passa normal (checado via auth/me, cacheado). O front trata o 503 (tela de manutenção).
    if (!BYPASS_MANUTENCAO.has(targetPath)) {
      const m = await modoManutencao()
      if (m.ativo && !(await tokenEhMaster(headers['authorization'] || ''))) {
        return NextResponse.json(
          { error: 'maintenance', maintenance: true, message: m.mensagem || 'Sistema em manutenção. Volte em instantes.' },
          { status: 503 }
        )
      }
    }

    // O4.4c/d — bloqueios seletivos por rota (toggle master `system_signup_blocked` /
    // `system_credits_blocked`). Coarse, mesmo espírito da manutenção: o front lê o `/system-config`
    // e mostra a fila de espera ANTES de tentar, mas o portão de verdade é aqui — um POST direto na
    // rota é barrado com 403 mesmo assim (o back não confia no front). Fail-open (estadoSistema).
    if (targetPath === 'auth/register') {
      const s = await estadoSistema()
      if (s.signupBlocked) {
        return NextResponse.json({ error: 'signup_blocked', blocked: true }, { status: 403 })
      }
    }
    if (targetPath === 'payments/create') {
      const s = await estadoSistema()
      if (s.creditsBlocked) {
        return NextResponse.json({ error: 'credits_blocked', blocked: true }, { status: 403 })
      }
    }

    // F1.8g — MITIGACAO de borda (o portao de verdade e' do flow, no if_owned).
    // O webhook fiscal-audit/upload tem um ramo "sem token" que existe para o m2m da
    // HubFiscal.Api (auditoria sob demanda do Desktop, que fala DIRETO com o N8N e nao passa
    // por aqui). Nesse ramo o tenant vem do CORPO, entao uma requisicao vinda do navegador
    // SEM Authorization criava auditoria e disparava a cobranca em tenant alheio
    // (provado 2026-08-19: 403 'Sem acesso a esse tenant.' = passou pelo if_valid).
    // Como este proxy injeta a X-API-Key server-side, ele e' o unico jeito de o navegador
    // alcancar o webhook — exigir o Authorization aqui fecha esse caminho hoje, sem depender
    // de redeploy da Api. NAO substitui a correcao no flow: o back nao confia no front.
    const EXIGEM_AUTHORIZATION = new Set(['fiscal-audit/upload', 'fiscal-audit/upload-csv', 'companies-bulk-create', 'companies-set-status', 'companies-hard-delete', 'news/delete', 'academy/module-delete', 'academy/video-delete', 'produtos/consulta'])
    if (EXIGEM_AUTHORIZATION.has(targetPath) && !headers['authorization']) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }

    const body =
      req.method !== 'GET' && req.method !== 'HEAD' ? await req.text() : undefined

    // `no-store` é o padrão certo aqui: quase tudo que passa por este proxy é dado de UM tenant, e
    // cache compartilhado em dado de tenant é vazamento, não otimização.
    //
    // A exceção é a rota abaixo, e ela é exceção por três motivos ao mesmo tempo: é PÚBLICA (sai
    // sem Authorization), é GLOBAL (a resposta é idêntica para todo mundo) e é lida em TODA carga
    // de página — o MaintenanceGate vive no layout, então cada navegação do contador virava uma
    // execução no n8n. Medido em 29/09: 2,2/min de `system-config` com ninguém mexendo em
    // configuração nenhuma, o maior consumidor ocioso do sistema depois do meu endpoint de
    // diagnóstico.
    //
    // Eu já tinha "consertado" isso hoje, e o conserto pegou só metade: o cache que pus cobre a
    // checagem INTERNA de manutenção (`estadoSistema()`), que é outro caminho de código. O
    // navegador chama `/system-config` como rota de dados comum e caía aqui, no `no-store`.
    //
    // O `revalidate` usa o Data Cache do Next, que é COMPARTILHADO entre as instâncias da Vercel —
    // é isso que faz N navegações virarem 1 leitura. O preço é o mesmo já aceito lá em cima:
    // ligar a manutenção pode levar até 5 min para aparecer em quem já está com a página aberta.
    const CACHE_PUBLICO_GLOBAL: Record<string, number> = { 'system-config': 300 }
    const ttl = req.method === 'GET' ? CACHE_PUBLICO_GLOBAL[targetPath] : undefined

    const res = await fetch(target, {
      method: req.method,
      headers,
      body,
      // As duas opções são mutuamente exclusivas: passar `cache:'no-store'` junto anula o
      // `revalidate` em silêncio, que é exatamente o tipo de conserto que parece feito e não está.
      ...(ttl ? { next: { revalidate: ttl } } : { cache: 'no-store' as const }),
    })

    // Read body as text to avoid streaming issues
    const resText = await res.text()

    // For error responses, try to extract a meaningful message from upstream
    if (!res.ok) {
      let upstreamMessage: string | undefined
      try {
        const upstreamJson = JSON.parse(resText)
        upstreamMessage = upstreamJson?.message || upstreamJson?.error
      } catch { /* ignore */ }
      // corpo completo do upstream só no log do servidor — nunca no corpo da resposta ao cliente
      if (res.status >= 500) console.error('[n8n-proxy] upstream', res.status, resText.slice(0, 1000))
      return NextResponse.json(
        {
          message: upstreamMessage || `Erro ${res.status}`,
          error: 'upstream_error',
          status: res.status,
        },
        { status: res.status }
      )
    }

    // For success, forward the response
    const resHeaders = new Headers()
    res.headers.forEach((value, key) => {
      if (!['transfer-encoding', 'content-encoding', 'content-length'].includes(key)) {
        resHeaders.set(key, value)
      }
    })

    // A2.7 — o token nasce aqui e NÃO chega ao JavaScript.
    //
    // Login/registro respondem `{token, user, tenants}`. O token é tirado do corpo e gravado num
    // cookie HttpOnly; o navegador recebe o resto. Antes ele ia para o `localStorage`, onde
    // qualquer script da página — o nosso ou o de uma dependência comprometida — conseguia ler
    // uma credencial de 72h e levá-la embora.
    if (ROTAS_QUE_EMITEM_SESSAO.has(targetPath)) {
      let corpoJson: unknown
      try { corpoJson = JSON.parse(resText) } catch { corpoJson = null }
      const { token, corpo } = separarToken(corpoJson)
      // `pareceJwt` para não gravar como sessão qualquer string que apareça num campo `token`.
      if (token && pareceJwt(token)) {
        // O Content-Length do upstream não vale mais: o corpo encolheu.
        resHeaders.delete('content-length')
        const resposta = NextResponse.json(corpo, { status: res.status, headers: resHeaders })
        resposta.cookies.set(NOME_COOKIE, token, opcoesCookie(process.env.NODE_ENV === 'production'))
        return resposta
      }
    }

    // COMO o NCM foi obtido (o "método"/origem) é sigiloso: só admin de sistema vê. A UI já esconde,
    // mas o dado não pode nem trafegar para o não-admin. Aqui, server-side, tiramos o método das
    // respostas de auditoria quando quem chama NÃO é master. O gate é por usuário (token), não por
    // tenant. Usamos a variante FAIL-CLOSED: na dúvida, esconde (o oposto do gate de manutenção).
    if (ROTAS_AUDITORIA_COM_METODO.has(targetPath)) {
      const ehMaster = await tokenEhMasterEstrito(headers['authorization'] || '')
      if (!ehMaster) {
        let corpoJson: unknown
        try { corpoJson = JSON.parse(resText) } catch { corpoJson = null }
        if (corpoJson !== null) {
          const limpo = esconderMetodoAuditoria(corpoJson)
          resHeaders.delete('content-length') // o corpo mudou de tamanho
          return NextResponse.json(limpo, { status: res.status, headers: resHeaders })
        }
      }
    }

    // Logout: o backend invalida o token do lado dele; aqui o cookie morre do lado de cá. Fazer
    // só um dos dois deixaria meia sessão viva.
    if (ROTAS_QUE_ENCERRAM_SESSAO.has(targetPath)) {
      const resposta = new NextResponse(resText, { status: res.status, headers: resHeaders })
      resposta.cookies.set(NOME_COOKIE, '', { ...opcoesCookie(process.env.NODE_ENV === 'production'), maxAge: 0 })
      return resposta
    }

    return new NextResponse(resText, { status: res.status, headers: resHeaders })
  } catch (err) {
    // detalhe/stack só no log do servidor — nunca no corpo da resposta
    console.error('[n8n-proxy] crash:', err instanceof Error ? err.stack : String(err))
    return NextResponse.json(
      { error: 'proxy_crash' },
      { status: 502 }
    )
  }
}

// E17: "Baixar logs" espera o Desktop juntar e enviar o .zip (até ~45 s na Api).
export const maxDuration = 60

export const GET = proxy
export const POST = proxy
export const PUT = proxy
export const DELETE = proxy
