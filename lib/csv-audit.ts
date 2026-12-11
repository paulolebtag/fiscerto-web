/**
 * AUDCSV — de-para de colunas para Auditoria por planilha (CSV).
 *
 * ⚠️ Camada de APRESENTAÇÃO/UX apenas. Parse, auto-mapeamento e recorte de colunas aqui são só
 * para a experiência: o backend (API-Fiscal-Audit-Upload-CSV) RE-VALIDA tudo (posse da empresa,
 * dedup, regime pela empresa, saldo/cobrança) e nunca confia no front. Nenhuma regra de negócio
 * de auditoria mora aqui.
 *
 * Reusa `parseCsv` e `norm` do E5 (lib/csv-import) — mesmo parser (papaparse), mesma
 * normalização de cabeçalho. Só o dicionário de campos e o payload são próprios da auditoria.
 */
import { parseCsv, norm, type ParsedCsv } from './csv-import'

export { parseCsv, norm }
export type { ParsedCsv }

/** Campo que o motor de auditoria consome por item. `key` = a chave do corpo do flow. */
export interface AuditCanonField {
  key: string
  /** coluna real em fiscal_audit_items (referência; o front não escreve nela) */
  coluna: string
  label: string
  required: boolean
  /** nomes de coluna que auto-casam (normalizados), além do próprio label */
  aliases: string[]
}

// Espelha a §4 do PLANO_AUDITORIA_CSV. Só "Descrição" é obrigatória — o motor classifica por ela.
export const AUDIT_CANON_FIELDS: AuditCanonField[] = [
  { key: 'xprod', coluna: 'item_xprod', label: 'Descrição do produto', required: true,
    aliases: ['descricao', 'descricao produto', 'produto', 'nome', 'nome produto', 'item',
              'mercadoria', 'desc', 'descricao do item', 'descricao da mercadoria'] },
  { key: 'ncm', coluna: 'item_ncm', label: 'NCM declarado', required: false,
    aliases: ['ncm', 'ncm sh', 'cod ncm', 'codigo ncm'] },
  { key: 'cfop', coluna: 'item_cfop', label: 'CFOP', required: false,
    aliases: ['cfop', 'cod fiscal', 'codigo fiscal'] },
  { key: 'csosn', coluna: 'item_csosn', label: 'CST / CSOSN (ICMS)', required: false,
    aliases: ['cst', 'csosn', 'cst icms', 'cst csosn', 'situacao tributaria', 'situacao tributaria icms'] },
  { key: 'pis', coluna: 'item_pis', label: 'CST do PIS', required: false,
    aliases: ['pis', 'cst pis', 'situacao pis'] },
  { key: 'cofins', coluna: 'item_cofins', label: 'CST do COFINS', required: false,
    aliases: ['cofins', 'cst cofins', 'situacao cofins'] },
  { key: 'cest', coluna: 'item_cest', label: 'CEST', required: false,
    aliases: ['cest', 'cod cest', 'codigo cest'] },
  { key: 'cean', coluna: 'item_cean', label: 'EAN / GTIN', required: false,
    aliases: ['ean', 'gtin', 'ean gtin', 'codigo barras', 'cod barras', 'codigo de barras'] },
  { key: 'cprod', coluna: 'item_cprod', label: 'Código do produto', required: false,
    aliases: ['codigo', 'cod', 'cod produto', 'codigo produto', 'sku', 'referencia', 'cod interno'] },
  { key: 'qcom', coluna: 'item_qcom', label: 'Quantidade', required: false,
    aliases: ['quantidade', 'qtd', 'qtde', 'quant', 'qtd comercial'] },
  { key: 'vuncom', coluna: 'item_vuncom', label: 'Valor unitário', required: false,
    aliases: ['valor unitario', 'vl unitario', 'preco', 'preco unitario', 'valor unit', 'vlr unitario'] },
  { key: 'vprod', coluna: 'item_vprod', label: 'Valor total', required: false,
    aliases: ['valor total', 'vl total', 'total', 'valor', 'vlr total', 'valor produto'] },
  { key: 'ucom', coluna: 'item_ucom', label: 'Unidade', required: false,
    aliases: ['unidade', 'un', 'um', 'unid', 'unidade comercial'] },
]

/** Mapa key→coluna do arquivo, auto-casado por label/alias. Sem match = ''. */
export function autoMapAudit(headers: string[]): Record<string, string> {
  const normHeaders = headers.map((h) => ({ raw: h, n: norm(h) }))
  const out: Record<string, string> = {}
  for (const f of AUDIT_CANON_FIELDS) {
    const candidatos = [norm(f.label), ...f.aliases.map(norm)]
    const achou = normHeaders.find((h) => candidatos.includes(h.n))
    out[f.key] = achou ? achou.raw : ''
  }
  return out
}

/** true quando os obrigatórios (Descrição) estão mapeados — habilita o "Continuar". */
export function mapeamentoValido(mapping: Record<string, string>): boolean {
  return AUDIT_CANON_FIELDS.filter((f) => f.required).every((f) => !!mapping[f.key])
}

export interface AuditCsvRow {
  /** valores por key canônico (strings cruas do CSV, recortadas para as colunas mapeadas) */
  values: Record<string, string>
  /** 'ok' quando tem Descrição; 'sem_descricao' quando a linha não classifica */
  status: 'ok' | 'sem_descricao'
  linha: number
}

/** Aplica o mapeamento às linhas do CSV. Só a Descrição é exigida (UX). */
export function montarLinhasAudit(
  parsed: ParsedCsv,
  mapping: Record<string, string>,
): AuditCsvRow[] {
  return parsed.rows.map((row, i) => {
    const values: Record<string, string> = {}
    for (const f of AUDIT_CANON_FIELDS) {
      const col = mapping[f.key]
      values[f.key] = col ? (row[col] ?? '').toString().trim() : ''
    }
    const status: AuditCsvRow['status'] = values.xprod ? 'ok' : 'sem_descricao'
    return { values, status, linha: i + 1 }
  })
}

/**
 * Payload para o backend: só linhas com Descrição viram objeto. Campos vazios são OMITIDOS
 * (o backend trata ausência como "não declarado" — aquele campo simplesmente não é auditado).
 */
export function linhasParaPayloadAudit(linhas: AuditCsvRow[]): Record<string, string>[] {
  return linhas
    .filter((l) => l.status === 'ok')
    .map((l) => {
      const obj: Record<string, string> = {}
      for (const f of AUDIT_CANON_FIELDS) {
        const v = l.values[f.key]
        if (v) obj[f.key] = v
      }
      return obj
    })
}

export const AUDIT_STATUS_LABEL: Record<AuditCsvRow['status'], string> = {
  ok: 'Válida',
  sem_descricao: 'Sem descrição (não audita)',
}
