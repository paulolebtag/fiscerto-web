/**
 * E5 — importação de CSV para cadastro em massa de empresas.
 *
 * ⚠️ Camada de APRESENTAÇÃO/UX apenas. Parse do arquivo, auto-mapeamento de colunas e
 * validação por linha aqui são só para a experiência: o backend (`bulk_create_companies`)
 * RE-VALIDA tudo (CNPJ, UF, regime, dedup, crédito, teto do trial) e nunca confia no front.
 *
 * Se a Auditoria por CSV (AUDCSV) também for aprovada, o parser + o auto-map genérico saem
 * daqui para servir aos dois — mesma dependência (papaparse), mesmo componente de de-para.
 */
import Papa from 'papaparse'
import { isValidCNPJ } from './validators'
import { unmask } from './masks'
import { ESTADOS_BR } from './estados'

/** Campo canônico do cadastro de empresa (espelha o zod do CompanyDialog). */
export interface CanonField {
  key: string
  label: string
  required: boolean
  /** Nomes de coluna que auto-casam (normalizados) — além do próprio label. */
  aliases: string[]
}

// Os 4 obrigatórios (nome, cnpj, uf, regime) espelham exatamente o schema do CompanyDialog.
export const CANON_FIELDS: CanonField[] = [
  { key: 'company_nome', label: 'Nome / Razão social', required: true,
    aliases: ['nome', 'razao social', 'razao', 'empresa', 'nome empresa', 'nome fantasia'] },
  { key: 'company_cnpj', label: 'CNPJ', required: true,
    aliases: ['cnpj', 'cnpj empresa', 'documento'] },
  { key: 'company_uf', label: 'Estado (UF)', required: true,
    aliases: ['uf', 'estado', 'sigla uf', 'sigla'] },
  { key: 'company_regime_federal', label: 'Regime tributário', required: true,
    aliases: ['regime', 'regime tributario', 'regime federal', 'tributacao'] },
  { key: 'company_codigo', label: 'Código da empresa', required: false,
    aliases: ['codigo', 'cod', 'codigo empresa', 'codigo interno'] },
  { key: 'company_email', label: 'E-mail', required: false,
    aliases: ['email', 'e-mail', 'e mail'] },
  { key: 'company_ie', label: 'Inscrição Estadual', required: false,
    aliases: ['ie', 'inscricao estadual', 'inscricao', 'insc estadual'] },
  { key: 'company_municipio', label: 'Município', required: false,
    aliases: ['municipio', 'cidade', 'municipio ibge'] },
  { key: 'company_endereco', label: 'Endereço', required: false,
    aliases: ['endereco', 'logradouro', 'rua', 'endereco completo'] },
  { key: 'company_cnae_principal', label: 'CNAE principal', required: false,
    aliases: ['cnae', 'cnae principal', 'atividade principal'] },
]

export const REGIMES_ACEITOS = ['simples', 'presumido', 'real', 'normal'] as const

const UFS = new Set(ESTADOS_BR.map((e) => e.sigla))

/** Normaliza texto p/ comparação: minúsculo, sem acento, sem pontuação, espaço único. */
export function norm(s: string): string {
  return (s || '')
    .toString()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export interface ParsedCsv {
  headers: string[]
  /** Cada linha é um objeto { header: valor } (strings). */
  rows: Record<string, string>[]
}

/** Lê o CSV no cliente (autodetecta separador ; ou ,). Erros de parse viram exceção. */
export function parseCsv(file: File): Promise<ParsedCsv> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim(),
      complete: (res) => {
        const headers = (res.meta.fields ?? []).filter((h) => h && h.trim() !== '')
        const rows = (res.data as Record<string, string>[]).filter((r) =>
          headers.some((h) => (r[h] ?? '').toString().trim() !== ''),
        )
        resolve({ headers, rows })
      },
      error: (err) => reject(err),
    })
  })
}

/** Mapa canônico→coluna do arquivo, auto-casado por label/alias. Sem match = ''. */
export function autoMap(headers: string[]): Record<string, string> {
  const normHeaders = headers.map((h) => ({ raw: h, n: norm(h) }))
  const out: Record<string, string> = {}
  for (const f of CANON_FIELDS) {
    const candidatos = [norm(f.label), ...f.aliases.map(norm)]
    const achou = normHeaders.find((h) => candidatos.includes(h.n))
    out[f.key] = achou ? achou.raw : ''
  }
  return out
}

export interface CanonRow {
  /** valores canônicos (strings cruas do CSV, já recortadas para os campos mapeados) */
  values: Record<string, string>
  /** status de validação de UX; 'ok' = passa nos 4 obrigatórios */
  status: 'ok' | 'cnpj_invalido' | 'nome_vazio' | 'uf_invalida' | 'regime_invalido' | 'duplicado'
  linha: number
}

/** Aplica o mapeamento às linhas e valida cada uma (UX). Marca duplicadas no próprio arquivo. */
export function montarLinhas(
  parsed: ParsedCsv,
  mapping: Record<string, string>,
): CanonRow[] {
  const vistos = new Set<string>()
  return parsed.rows.map((row, i) => {
    const values: Record<string, string> = {}
    for (const f of CANON_FIELDS) {
      const col = mapping[f.key]
      values[f.key] = col ? (row[col] ?? '').toString().trim() : ''
    }
    let status: CanonRow['status'] = 'ok'
    const cnpjDigits = unmask(values.company_cnpj || '')
    const uf = (values.company_uf || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2)
    const regime = norm(values.company_regime_federal)
    if (!values.company_nome) status = 'nome_vazio'
    else if (!isValidCNPJ(values.company_cnpj || '')) status = 'cnpj_invalido'
    else if (!UFS.has(uf)) status = 'uf_invalida'
    else if (!REGIMES_ACEITOS.includes(regime as (typeof REGIMES_ACEITOS)[number]))
      status = 'regime_invalido'
    else if (vistos.has(cnpjDigits)) status = 'duplicado'
    if (status === 'ok') vistos.add(cnpjDigits)
    return { values, status, linha: i + 1 }
  })
}

export const STATUS_LABEL: Record<CanonRow['status'], string> = {
  ok: 'Válida',
  cnpj_invalido: 'CNPJ inválido',
  nome_vazio: 'Nome vazio',
  uf_invalida: 'UF desconhecida',
  regime_invalido: 'Regime não reconhecido',
  duplicado: 'Duplicada na planilha',
}

/** Motivos de rejeição vindos do backend → texto amigável. */
export const REJECT_LABEL: Record<string, string> = {
  nome_vazio: 'Nome vazio',
  cnpj_invalido: 'CNPJ inválido',
  uf_invalida: 'UF desconhecida',
  regime_invalido: 'Regime não reconhecido',
}

/** Payload que vai para o backend: só as linhas válidas viram objeto canônico. */
export function linhasParaPayload(linhas: CanonRow[]): Record<string, unknown>[] {
  return linhas
    .filter((l) => l.status === 'ok')
    .map((l) => {
      const v = l.values
      const obj: Record<string, unknown> = {
        company_nome: v.company_nome,
        company_cnpj: unmask(v.company_cnpj),
        company_uf: v.company_uf.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2),
        company_regime_federal: norm(v.company_regime_federal),
      }
      if (v.company_codigo) obj.company_codigo = v.company_codigo
      if (v.company_email) obj.company_email = v.company_email
      if (v.company_ie) obj.company_ie = unmask(v.company_ie)
      if (v.company_municipio) obj.company_municipio = v.company_municipio
      if (v.company_endereco) obj.company_endereco = v.company_endereco
      if (v.company_cnae_principal) obj.company_cnae_principal = v.company_cnae_principal
      return obj
    })
}
