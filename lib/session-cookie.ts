/**
 * A2.7 — a sessão sai do `localStorage` e vai para um cookie HttpOnly.
 *
 * POR QUE: o token de sessão vale 72h e abre a API inteira. No `localStorage` ele é legível por
 * **qualquer** JavaScript da página — o nosso e o de qualquer dependência comprometida. Um XSS
 * deixa de ser "roubou a tela" e vira "roubou a conta por 3 dias". Em cookie HttpOnly o navegador
 * envia o token sozinho e **o JavaScript não consegue lê-lo**, nem o nosso.
 *
 * ONDE A TROCA ACONTECE: no proxy `/api/n8n/[...path]`. Ele já é o único caminho do navegador até
 * o N8N, então é onde dá para (a) tirar o token da resposta de login antes de ela chegar ao JS e
 * (b) recolocá-lo no `Authorization` das chamadas seguintes. Isso é encanamento de sessão, não
 * regra de negócio — a decisão de quem entra continua inteira no backend.
 *
 * O QUE ISTO **NÃO** RESOLVE: um XSS ainda consegue *fazer chamadas* como o usuário, porque o
 * navegador anexa o cookie. O que ele deixa de conseguir é **levar a credencial embora** e usá-la
 * de fora, depois, em outro lugar. É uma redução real de dano, não uma bala de prata.
 */

/** Nome do cookie. `hf_` para não colidir com o `trm_` legado do localStorage. */
export const NOME_COOKIE = "hf_session";

/** Rotas cuja resposta contém um token novo — é nelas que o cookie nasce. */
export const ROTAS_QUE_EMITEM_SESSAO = new Set([
  "auth/login",
  "auth/register",
  "auth/register-client",
]);

/** Rotas que encerram a sessão — é nelas que o cookie morre. */
export const ROTAS_QUE_ENCERRAM_SESSAO = new Set(["auth/logout"]);

export interface OpcoesCookie {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
}

/**
 * Opções do cookie de sessão.
 *
 * - `httpOnly`: o ponto do item. Sem isto, é só um localStorage com outro nome.
 * - `sameSite: "lax"`: bloqueia CSRF em POST vindo de outro site, mas deixa o usuário voltar de
 *   um link externo já logado. `strict` quebraria o retorno do OAuth do Google.
 * - `secure`: sempre, menos em desenvolvimento — em `http://localhost` um cookie `Secure` não é
 *   guardado e ninguém consegue logar na própria máquina.
 * - `maxAge`: 72h, o mesmo do token. Cookie que vive mais que o token deixa o usuário numa
 *   sessão que parece válida e não é.
 */
export function opcoesCookie(producao: boolean): OpcoesCookie {
  return {
    httpOnly: true,
    secure: producao,
    sameSite: "lax",
    path: "/",
    maxAge: 72 * 60 * 60,
  };
}

/**
 * Tira o token do corpo da resposta de login/registro.
 *
 * Devolve `{ token, corpo }` — `corpo` é o que o navegador recebe, já **sem** o token. Se o JS
 * ainda recebesse o token, ele poderia guardá-lo de volta no localStorage e o item viraria
 * enfeite.
 */
export function separarToken(corpo: unknown): { token: string | null; corpo: unknown } {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) {
    return { token: null, corpo };
  }
  const obj = corpo as Record<string, unknown>;
  const bruto = obj.token;
  if (typeof bruto !== "string" || !bruto.trim()) {
    return { token: null, corpo };
  }
  const { token: _descartado, ...resto } = obj;
  return { token: bruto.trim(), corpo: resto };
}

/**
 * Um JWT tem 3 partes separadas por ponto. Não valida assinatura (isso é do backend) — só evita
 * gravar num cookie de sessão qualquer string que apareça num campo chamado `token`.
 */
export function pareceJwt(valor: string | null | undefined): boolean {
  if (!valor) return false;
  const partes = valor.split(".");
  return partes.length === 3 && partes.every((p) => p.length > 0);
}
