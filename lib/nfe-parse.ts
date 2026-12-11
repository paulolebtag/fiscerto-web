/**
 * Pré-parse do XML de NF-e (mod 55) / NFC-e (mod 65) no NAVEGADOR.
 *
 * ⚠️ Isto é APENAS UX: lê o arquivo que o usuário selecionou para (a) exibir os dados
 * identificados e (b) sugerir a empresa pelo CNPJ. NÃO decide nada fiscal e NÃO consome
 * crédito. A auditoria autoritativa (parse + scoring + cobrança) roda no backend em
 * `/fiscal-audit/upload`. Nunca mova regra de negócio para cá (regra de ouro front/back).
 */

export interface NfeParsed {
  /** Modelo fiscal: '55' = NF-e, '65' = NFC-e. */
  modelo: string | null
  /** Rótulo amigável do tipo da nota. */
  tipoLabel: string | null
  numero: string | null
  serie: string | null
  /** CNPJ do emitente (só dígitos). */
  emitCnpj: string | null
  emitNome: string | null
  emitUf: string | null
  emitMunicipio: string | null
  /** CNPJ/CPF do destinatário (só dígitos), quando houver. */
  destDoc: string | null
  destNome: string | null
  /** Quantidade de itens (elementos <det>). */
  qtdItens: number
}

function digits(v: string | null | undefined): string | null {
  if (!v) return null
  const d = v.replace(/\D/g, '')
  return d || null
}

/** textContent do primeiro descendente com o local-name informado (ignora namespace). */
function firstText(root: Element | Document, localName: string): string | null {
  const els = root.getElementsByTagName(localName)
  const el = els && els.length > 0 ? els[0] : null
  const t = el?.textContent?.trim()
  return t || null
}

/** Primeiro descendente com o local-name informado. */
function firstEl(root: Element | Document, localName: string): Element | null {
  const els = root.getElementsByTagName(localName)
  return els && els.length > 0 ? els[0] : null
}

const MODELO_LABEL: Record<string, string> = {
  '55': 'NF-e (modelo 55)',
  '65': 'NFC-e (modelo 65)',
}

/**
 * Lê o XML e extrai os campos de identificação. Lança Error se não parecer um XML de NF-e/NFC-e.
 */
export function parseNfeXml(xmlText: string): NfeParsed {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml')

  // DOMParser não lança em XML inválido — sinaliza via <parsererror>.
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Arquivo XML inválido ou corrompido.')
  }

  const infNFe = firstEl(doc, 'infNFe')
  if (!infNFe) {
    throw new Error('XML não parece uma NF-e/NFC-e (elemento infNFe não encontrado).')
  }

  const ide = firstEl(infNFe, 'ide')
  const emit = firstEl(infNFe, 'emit')
  const dest = firstEl(infNFe, 'dest')
  const enderEmit = emit ? firstEl(emit, 'enderEmit') : null

  const modelo = ide ? firstText(ide, 'mod') : null

  const emitCnpj = emit ? digits(firstText(emit, 'CNPJ')) : null
  const destDoc = dest ? digits(firstText(dest, 'CNPJ') ?? firstText(dest, 'CPF')) : null

  return {
    modelo,
    tipoLabel: modelo ? MODELO_LABEL[modelo] ?? `Modelo ${modelo}` : null,
    numero: ide ? firstText(ide, 'nNF') : null,
    serie: ide ? firstText(ide, 'serie') : null,
    emitCnpj,
    emitNome: emit ? firstText(emit, 'xNome') : null,
    emitUf: enderEmit ? firstText(enderEmit, 'UF') : null,
    emitMunicipio: enderEmit ? firstText(enderEmit, 'xMun') : null,
    destDoc,
    destNome: dest ? firstText(dest, 'xNome') : null,
    qtdItens: infNFe.getElementsByTagName('det').length,
  }
}
