/**
 * U7.5 — abas de trabalho.
 *
 * O problema: auditar é trabalho de ir e voltar. A pessoa abre uma auditoria, precisa conferir o
 * cadastro da empresa, volta, compara com outra nota. Hoje cada ida dessas custa uma navegação
 * inteira e o lugar se perde — a lista volta ao topo, o filtro some.
 *
 * As abas guardam **o que está aberto**, não o estado da tela. É uma decisão consciente: guardar
 * scroll e filtro de cada aba prometeria uma restauração fiel que a primeira mudança de dados
 * quebraria. Aba que volta para o lugar errado é pior que aba que volta para o começo.
 */

export type TipoAba = "auditoria" | "empresa" | "relatorio" | "lista";

export interface Aba {
  /** Chave estável: o próprio caminho. Abrir a mesma coisa duas vezes não cria duas abas. */
  href: string;
  tipo: TipoAba;
  /** O que aparece na aba. Nasce genérico e é trocado pelo nome real quando a página resolve. */
  titulo: string;
}

/**
 * Teto de abas abertas.
 *
 * Era 8, e 8 estava errado na prática: numa tela larga oito abas curtas **cabem**, então a faixa
 * nunca transbordava — as setas de rolagem não apareciam nunca e o scroll horizontal não tinha o
 * que rolar. O recurso existia e era inalcançável.
 *
 * 15 mantém o teto (a barra continua tendo fim) e deixa o transbordo acontecer de verdade em uso
 * normal, que é quando as setas passam a servir para alguma coisa.
 */
export const MAX_ABAS = 15;

/**
 * Só estas rotas viram aba: as duas telas de trabalho (auditoria, empresa, relatório) e as duas
 * LISTAS a que se volta o tempo todo. Dashboard, configurações e o resto **não** — se todo clique
 * virasse aba, a barra encheria de coisa que ninguém quer manter aberta.
 */
const PADROES: { re: RegExp; tipo: TipoAba; rotulo: string }[] = [
  { re: /^\/audits\/([0-9a-f-]{36})$/i, tipo: "auditoria", rotulo: "Auditoria" },
  { re: /^\/companies\/([0-9a-f-]{36})$/i, tipo: "empresa", rotulo: "Empresa" },
  { re: /^\/relatorios\/([0-9a-f-]{36})$/i, tipo: "relatorio", rotulo: "Relatório" },
  // As LISTAS também viram aba (pedido do Paulo, 31/08). Eu tinha decidido o contrário para a
  // barra não encher — mas a lista é um contexto de trabalho ao qual se volta o tempo todo, e
  // com o teto de 8 ela não atrapalha. O argumento dele é melhor que o meu.
  { re: /^\/companies$/i, tipo: "lista", rotulo: "Empresas" },
  { re: /^\/audits$/i, tipo: "lista", rotulo: "Auditorias" },
];

/** O caminho merece uma aba? Devolve a aba "crua" (título genérico) ou `null`. */
export function abaDoCaminho(href: string | null | undefined): Aba | null {
  const p = (href ?? "").split("?")[0].replace(/\/+$/, "");
  for (const { re, tipo, rotulo } of PADROES) {
    const m = re.exec(p);
    if (m) return { href: p, tipo, titulo: rotulo };
  }
  return null;
}

/**
 * Abre (ou reaproveita) uma aba.
 *
 * Reaproveitar é o ponto: abrir a mesma auditoria pela busca, pelo link e pela lista tem de dar
 * **uma** aba, não três. E a aba existente **mantém o título já resolvido** — recolocar o rótulo
 * genérico faria "Nota 12345" virar "Auditoria" na frente do usuário.
 */
export function abrir(abas: Aba[], nova: Aba): Aba[] {
  const jaTem = abas.find((a) => a.href === nova.href);
  if (jaTem) return abas;
  const proximas = [...abas, nova];
  if (proximas.length <= MAX_ABAS) return proximas;
  // Estourou o teto: sai a mais antiga. A recém-aberta é justamente a que a pessoa quer.
  return proximas.slice(proximas.length - MAX_ABAS);
}

/** Fecha uma aba. */
export function fechar(abas: Aba[], href: string): Aba[] {
  return abas.filter((a) => a.href !== href);
}

/**
 * Para onde ir depois de fechar a aba ATIVA.
 *
 * Volta para a **vizinha da esquerda** (ou a da direita, se era a primeira). Mandar sempre para a
 * lista jogaria fora o contexto que as abas existem para preservar.
 */
export function proximoDestino(abas: Aba[], fechada: string, fallback: string): string {
  const i = abas.findIndex((a) => a.href === fechada);
  if (i < 0) return fallback;
  const restantes = fechar(abas, fechada);
  if (restantes.length === 0) return fallback;
  return (restantes[i - 1] ?? restantes[0]).href;
}

/** Renomeia uma aba quando a página descobre o nome de verdade. */
export function renomear(abas: Aba[], href: string, titulo: string): Aba[] {
  const t = (titulo ?? "").trim();
  if (!t) return abas;
  let mudou = false;
  const proximas = abas.map((a) => {
    if (a.href !== href || a.titulo === t) return a;
    mudou = true;
    return { ...a, titulo: t };
  });
  // Devolver o MESMO array quando nada mudou evita re-render em cadeia no React.
  return mudou ? proximas : abas;
}

/**
 * Chave de armazenamento **por tenant**.
 *
 * Não é organização: é privacidade. O título da aba carrega o nome da empresa; uma chave única
 * faria as abas do cliente A aparecerem ao trocar para o cliente B — vazamento de nome de cliente
 * dentro do próprio navegador do contador.
 */
export function chaveDeArmazenamento(tenantId: number | null | undefined): string | null {
  if (tenantId == null || !Number.isFinite(tenantId)) return null;
  return `hf_abas_${tenantId}`;
}

/** Lê as abas guardadas. Qualquer coisa estranha vira lista vazia — nunca estoura. */
export function carregar(bruto: string | null | undefined): Aba[] {
  if (!bruto) return [];
  try {
    const v = JSON.parse(bruto);
    if (!Array.isArray(v)) return [];
    return v
      .filter(
        (a): a is Aba =>
          !!a && typeof a.href === "string" && typeof a.titulo === "string" &&
          PADROES.some((p) => p.re.test(a.href)),
      )
      .slice(0, MAX_ABAS)
      .map((a) => ({ href: a.href, tipo: a.tipo, titulo: a.titulo }));
  } catch {
    return [];
  }
}

/**
 * Move a aba `arrastada` para a posição da aba `alvo` (arrastar e soltar).
 *
 * Ordem é memória de trabalho: a pessoa agrupa as auditorias da mesma empresa, deixa a lista na
 * ponta. Sem poder reordenar, a barra fica na ordem em que as coisas foram abertas — que é a
 * ordem em que ela **não** pensa nelas.
 */
export function mover(abas: Aba[], arrastada: string, alvo: string): Aba[] {
  if (arrastada === alvo) return abas;
  const de = abas.findIndex((a) => a.href === arrastada);
  const para = abas.findIndex((a) => a.href === alvo);
  // Href desconhecido (aba fechada no meio do arrasto, por exemplo): não mexe em nada.
  if (de < 0 || para < 0) return abas;
  const proximas = [...abas];
  const [movida] = proximas.splice(de, 1);
  proximas.splice(para, 0, movida);
  return proximas;
}
