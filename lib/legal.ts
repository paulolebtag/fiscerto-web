/**
 * Versões vigentes dos documentos legais (L3.1).
 *
 * POR QUE ISTO EXISTE: a LGPD põe o ônus da prova no controlador (art. 8º §2º). Hoje o cadastro
 * grava só `user_tos_accepted = true` — isso não prova QUAL versão a pessoa aceitou, quando, nem
 * de onde. A prova auditável vive na tabela `aceites_termos` (append-only); este módulo é a
 * **fonte única das versões** no front.
 *
 * ⚠️ Estas strings precisam bater em TRÊS lugares: aqui, no flow de cadastro (que grava a linha
 * em `aceites_termos`) e no cabeçalho do HTML de cada documento. Se divergirem, o app mostra uma
 * versão e o banco registra outra — e a prova perde o valor.
 *
 * Ao publicar uma nova versão de um documento: suba o número nos três lugares. Quem aceitou a
 * versão anterior passa a cair em `precisaReaceitar` e vê o pedido de novo aceite.
 */

export const VERSAO_TERMOS = "1.0";
export const VERSAO_PRIVACIDADE = "1.0";

export const URL_TERMOS = "/legal/termos";
export const URL_PRIVACIDADE = "/legal/privacidade";

export type DocumentoLegal = "termos" | "privacidade";

export interface DocumentoVigente {
  documento: DocumentoLegal;
  versao: string;
  url: string;
  rotulo: string;
}

export const DOCUMENTOS: DocumentoVigente[] = [
  { documento: "termos", versao: VERSAO_TERMOS, url: URL_TERMOS, rotulo: "Termos de Uso" },
  {
    documento: "privacidade",
    versao: VERSAO_PRIVACIDADE,
    url: URL_PRIVACIDADE,
    rotulo: "Política de Privacidade",
  },
];

/** Uma linha de `aceites_termos` como o backend devolve. */
export interface AceiteRegistrado {
  documento: DocumentoLegal;
  versao: string;
}

/**
 * Precisa pedir aceite? Sim quando falta o aceite da versão **vigente** de qualquer documento.
 * Tolera lista nula (conta nova, ou backend que ainda não devolve o campo) — na dúvida, pede.
 */
export function precisaReaceitar(aceites: AceiteRegistrado[] | null | undefined): boolean {
  const lista = Array.isArray(aceites) ? aceites : [];
  return DOCUMENTOS.some(
    (doc) => !lista.some((a) => a?.documento === doc.documento && a?.versao === doc.versao),
  );
}
