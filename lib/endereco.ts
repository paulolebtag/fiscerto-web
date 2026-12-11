/**
 * U7.4 — montar e desmontar o endereço da empresa.
 *
 * O banco guarda `company_endereco` como **um texto só**. Dar campos separados na tela sem mudar
 * o banco exige juntar na hora de salvar e separar na hora de abrir — e separar texto livre é
 * inerentemente impreciso.
 *
 * A escolha aqui é assumir isso em voz alta em vez de fingir precisão:
 *
 *  . o formato que NÓS escrevemos é fixo e conhecido: `logradouro, número, complemento — bairro`.
 *    Esse volta inteiro;
 *  . texto que veio de outro lugar (digitado à mão antes desta tela, importado, sincronizado)
 *    pode não casar. Nesse caso ele vai **inteiro para o campo `logradouro`** e nada é perdido —
 *    a pessoa vê o que tinha e reorganiza se quiser.
 *
 * O que NÃO se faz aqui: adivinhar. Um parser esperto que "quase sempre" acerta transforma
 * endereço de cliente em dado sutilmente errado, e ninguém percebe até a correspondência voltar.
 *
 * ⚠️ O certo mesmo seria o banco ter os campos separados. Isso é mudança de schema **e** de
 * contrato com o Desktop (§7) — fica registrado como o próximo passo, não escondido.
 */

export interface PartesEndereco {
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
}

export const ENDERECO_VAZIO: PartesEndereco = {
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
};

/** Separador do bairro. Travessão com espaços — não aparece em nome de rua. */
const SEP_BAIRRO = " — ";

/**
 * Junta as partes num texto só. Pedaço vazio simplesmente não entra — nada de "Rua X, , — ".
 */
export function formatarEndereco(p: Partial<PartesEndereco>): string {
  const antes = [p.logradouro, p.numero, p.complemento]
    .map((x) => (x ?? "").trim())
    .filter(Boolean)
    .join(", ");
  const bairro = (p.bairro ?? "").trim();
  if (antes && bairro) return `${antes}${SEP_BAIRRO}${bairro}`;
  return antes || bairro;
}

/**
 * Desmonta o texto de volta em partes.
 *
 * Reconhece o formato que esta tela escreve. Não reconheceu? Devolve tudo em `logradouro` — é o
 * comportamento que **não perde dado**, que importa mais do que acertar a separação.
 */
export function parseEndereco(texto: string | null | undefined): PartesEndereco {
  const t = (texto ?? "").trim();
  if (!t) return { ...ENDERECO_VAZIO };

  let resto = t;
  let bairro = "";
  const i = t.indexOf(SEP_BAIRRO);
  if (i >= 0) {
    resto = t.slice(0, i).trim();
    bairro = t.slice(i + SEP_BAIRRO.length).trim();
  }

  const partes = resto.split(",").map((x) => x.trim());
  if (partes.length === 1) {
    // Sem vírgula: não dá para saber onde termina a rua e começa o número. Vai inteiro.
    return { logradouro: partes[0], numero: "", complemento: "", bairro };
  }
  return {
    logradouro: partes[0],
    numero: partes[1] ?? "",
    // 3 vírgulas ou mais: o excesso é complemento, junto de novo — melhor que descartar.
    complemento: partes.slice(2).join(", "),
    bairro,
  };
}

/** `formatar(parse(x)) === x` para o que nós escrevemos? Usado pelos testes e pela decisão da UI. */
export function ehFormatoConhecido(texto: string | null | undefined): boolean {
  const t = (texto ?? "").trim();
  if (!t) return true;
  return formatarEndereco(parseEndereco(t)) === t;
}

/** Só os 8 dígitos. CEP com hífen, ponto ou espaço entra igual. */
export function normalizarCep(cep: string | null | undefined): string {
  return (cep ?? "").replace(/\D/g, "").slice(0, 8);
}

/** Um CEP só é buscável com os 8 dígitos — buscar com menos gasta chamada para dar erro. */
export function cepCompleto(cep: string | null | undefined): boolean {
  return normalizarCep(cep).length === 8;
}
