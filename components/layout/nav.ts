import { type IconName } from "@/components/ui/icon";

// Config de navegação COMPARTILHADA entre a Sidebar e a busca global (Ctrl+K). Movida da Sidebar
// para cá (U7.2) para não duplicar rotas/gating. Só dados + funções puras (sem React/JSX).

export interface NavCtx {
  isMasterAdmin: boolean;
  isMaster: boolean;
  isAdmin: boolean;
  isAgentsAdmin: boolean;
  hasTenant: boolean;
  isSubTenant: boolean;
  canHaveChildren: boolean;
}

export interface NavItem {
  href: string;
  label: string;
  icon: IconName | string;
  show: (ctx: NavCtx) => boolean;
  children?: NavItem[];
  /** Quando true, só fica ativo em match exato da rota (evita duplo-destaque entre irmãos que compartilham prefixo). */
  exact?: boolean;
  /** Override do cálculo de "ativo" — para casos como /audits (ativo em /audits e /audits/{id}, mas não em /audits/nova). */
  match?: (pathname: string) => boolean;
}

export interface NavGroup {
  section: string;
  items: NavItem[];
}

/** Deriva o contexto de permissões usado pelo `show` de cada item. */
export function buildNavCtx(
  user: { user_is_master_admin?: boolean | null } | null | undefined,
  selectedTenant:
    | {
        tenant_user_role?: string | null;
        tenant_is_master?: boolean | null;
        tenant_can_have_children?: boolean | null;
      }
    | null
    | undefined,
  isSubTenant: boolean,
): NavCtx {
  return {
    isMasterAdmin: !!user?.user_is_master_admin,
    isMaster: !!(user?.user_is_master_admin && selectedTenant?.tenant_is_master),
    isAdmin: selectedTenant?.tenant_user_role === "admin",
    isAgentsAdmin: selectedTenant?.tenant_user_role === "agents_admin",
    hasTenant: !!selectedTenant,
    isSubTenant,
    canHaveChildren: !!selectedTenant?.tenant_can_have_children,
  };
}

export function isItemActive(href: string, pathname: string, exact = false): boolean {
  if (pathname === href) return true;
  if (exact || href === "/dashboard") return false;
  return pathname.startsWith(href + "/");
}

// Menu por domínio (adotado do mockup do sócio) + nossos extras (Clientes, Usuários,
// Custos de IA, Área Master, Certificados) encaixados nos grupos com gating por papel.
export const NAV: NavGroup[] = [
  {
    section: "Início",
    items: [
      { href: "/dashboard", label: "Início", icon: "home", show: () => true, exact: true },
      // P6.2 — avisos do Hubfiscal e do escritório pai. Visível a qualquer tenant.
      { href: "/noticias", label: "Avisos", icon: "bell", show: (c) => c.hasTenant },
      // P6.1 — chamados. Filho abre para o pai; pai abre para o Hubfiscal (o backend decide).
      { href: "/suporte", label: "Suporte", icon: "inbox", show: (c) => c.hasTenant },
      // P6.3 — aulas do Hubfiscal e do escritório pai.
      { href: "/academia", label: "Academia", icon: "layers", show: (c) => c.hasTenant },
    ],
  },
  {
    section: "Empresas",
    items: [
      { href: "/companies", label: "Empresas", icon: "building", show: (c) => c.hasTenant },
      { href: "/certificados", label: "Certificados digitais", icon: "shield", show: (c) => c.hasTenant },
    ],
  },
  {
    section: "Notas fiscais",
    items: [
      { href: "/baixar-notas", label: "Baixar notas", icon: "download", show: (c) => c.hasTenant },
    ],
  },
  {
    section: "Auditoria tributária",
    items: [
      { href: "/audits/nova", label: "Nova auditoria", icon: "plus", show: (c) => c.hasTenant },
      {
        href: "/audits",
        label: "Auditorias",
        icon: "fileText",
        show: (c) => c.hasTenant,
        match: (p) => p === "/audits" || (p.startsWith("/audits/") && p !== "/audits/nova"),
      },
      { href: "/relatorios/produtos", label: "Produtos auditados", icon: "package", show: (c) => c.hasTenant, exact: true },
      { href: "/pesquisar-produto", label: "Pesquisar produto", icon: "search", show: (c) => c.hasTenant },
    ],
  },
  {
    section: "Relatórios",
    items: [
      { href: "/relatorios", label: "Relatórios", icon: "barChart", show: (c) => c.hasTenant, exact: true },
    ],
  },
  {
    section: "Financeiro",
    items: [
      { href: "/payments/creditos", label: "Créditos", icon: "dollar", show: (c) => c.hasTenant && (c.isAdmin || c.isAgentsAdmin || c.isMasterAdmin) },
      { href: "/payments", label: "Pagamentos", icon: "creditCard", show: (c) => c.hasTenant && (c.isAdmin || c.isAgentsAdmin || c.isMasterAdmin), exact: true },
      { href: "/payments/mensalidades", label: "Mensalidades", icon: "receipt", show: (c) => c.hasTenant && (c.isAdmin || c.isAgentsAdmin || c.isMasterAdmin) },
      { href: "/payments/custos-ia", label: "Custos de IA", icon: "cpu", show: (c) => c.hasTenant && (c.isAdmin || c.isAgentsAdmin || c.isMasterAdmin) },
      // B5.6 — o master usa para decidir; o cliente, para acompanhar o proprio pedido.
      { href: "/payments/estornos", label: "Estornos", icon: "refresh", show: (c) => c.hasTenant && (c.isAdmin || c.isMasterAdmin) },
      // G8.1 — indicação rende CRÉDITO, então mora no Financeiro, junto de onde o crédito
      // aparece. Visível para quem administra a conta: é quem entende o que a recompensa faz.
      { href: "/indicacao", label: "Indique e ganhe", icon: "users", show: (c) => c.hasTenant && (c.isAdmin || c.isAgentsAdmin || c.isMasterAdmin) },
    ],
  },
  {
    section: "Gestão",
    items: [
      { href: "/clients", label: "Clientes", icon: "users", show: (c) => c.hasTenant && !c.isSubTenant && (c.canHaveChildren || c.isMasterAdmin) && (c.isAdmin || c.isAgentsAdmin || c.isMasterAdmin) },
      { href: "/users", label: "Usuários", icon: "user", show: (c) => c.hasTenant && (c.isAdmin || c.isMasterAdmin) },
    ],
  },
  {
    section: "Master",
    items: [
      { href: "/tenants", label: "Tenants", icon: "layers", show: (c) => c.isMaster },
      // P6.5 — primeiro da seção: é a pergunta que se faz antes de configurar qualquer coisa.
      { href: "/master-dashboard", label: "Painel do negócio", icon: "barChart", show: (c) => c.isMasterAdmin },
      // E13 — irmão do P6.5, e de propósito uma rota separada: o "Painel do negócio" responde
      // como está o negócio NO AGREGADO; este responde onde o dinheiro entra e sai POR CLIENTE,
      // e quanto a IA nos custa. Dois modos empilhados numa tela só fariam alguém ler um número
      // achando que é do outro recorte.
      { href: "/master-custo-lucro", label: "Custo e lucro", icon: "dollar", show: (c) => c.isMasterAdmin },
      // E17 — suporte: baixar os logs de um app desktop conectado, sem pedir ao cliente.
      { href: "/master-desktop-logs", label: "Logs apps desktop", icon: "cpu", show: (c) => c.isMasterAdmin },
      // E16 — irmão do E17, do mesmo lado do balcão: as auditorias de TODOS os clientes numa
      // lista só, para responder "o que aconteceu com a minha nota" sem pedir print nem entrar
      // no tenant do cliente. Read-only. Esconder do menu nunca foi portão aqui: quem decide é o
      // user_is_master_admin do TOKEN, que entra como $1 no SQL e gateia as CTEs — sem o flag a
      // consulta não devolve uma linha, mesmo que alguém digite a URL.
      { href: "/master-support-audits", label: "Auditorias (suporte)", icon: "search", show: (c) => c.isMasterAdmin },
      // (POR-05) Fila dos "porquês" pedidos pelos contadores. Responder uma vez liga o fundamento
      // ao produto e vale para todas as empresas — por isso a fila é agrupada por produto, não
      // por pedido.
      { href: "/master-porque", label: "Pedidos de porquê", icon: "helpCircle", show: (c) => c.isMasterAdmin },
      // (v5 #8) Quando 2+ empresas respondem o MESMO NCM para o mesmo nome, a resposta vira candidata
      // a regra global. Só entra na base de todos com a aprovação do master (selo só com revisão).
      { href: "/master-promocao-ncm", label: "Promoção de NCM", icon: "checkCircle", show: (c) => c.isMasterAdmin },
      // Saúde dos downloads: vigia o captcha (serviço de TERCEIRO — quando ele cai, nós
      // caímos junto) e os "sucessos vazios", que são falhas disfarçadas e não aparecem
      // como erro em lugar nenhum. Ver master-downloads-health/page.tsx.
      { href: "/master-downloads-health", label: "Saúde dos downloads", icon: "alertTriangle", show: (c) => c.isMasterAdmin },
      // Aponta DIRETO para a tela. Antes vinha para `/master-settings`, que era só um
      // redirecionador para `/settings` -- e `/settings` redireciona para
      // `/settings/empresa`. Resultado: "Configurações globais" abria a tela de Empresa.
      { href: "/settings/sistema", label: "Configurações globais", icon: "settings", show: (c) => c.isMasterAdmin },
      { href: "/master-users", label: "Usuários master", icon: "shield", show: (c) => c.isMasterAdmin },
      { href: "/itens-reprovados", label: "Itens reprovados", icon: "alertTriangle", show: (c) => c.isMasterAdmin },
      { href: "/master-ncm-tax", label: "NCM / Tributação", icon: "database", show: (c) => c.isMasterAdmin },
    ],
  },
  {
    section: "Configurações",
    items: [
      {
        href: "/settings",
        label: "Configurações",
        icon: "settings",
        show: (c) => c.hasTenant,
        exact: true,
        children: [
          { href: "/settings/empresa", label: "Empresa", icon: "building", show: (c) => c.hasTenant },
          { href: "/settings/plano", label: "Plano e cobrança", icon: "receipt", show: (c) => c.hasTenant && (c.isAdmin || c.isMasterAdmin) },
          { href: "/settings/pagamentos", label: "Mercado Pago", icon: "creditCard", show: (c) => c.hasTenant && (c.isAdmin || c.isMasterAdmin) },
          { href: "/settings/aparencia", label: "Aparência", icon: "eye", show: (c) => c.hasTenant && (c.isAdmin || c.isMasterAdmin) },
          { href: "/settings/conta", label: "Conta", icon: "user", show: () => true },
          { href: "/settings/sistema", label: "Sistema", icon: "cpu", show: (c) => c.isMaster },
        ],
      },
      { href: "/change-password", label: "Trocar senha", icon: "key", show: () => true },
    ],
  },
];

/** Achata a NAV nos itens visíveis para o `ctx` (inclui filhos). Usado pela busca global. */
export function flattenVisibleNav(ctx: NavCtx): { href: string; label: string; icon: IconName | string; section: string }[] {
  const out: { href: string; label: string; icon: IconName | string; section: string }[] = [];
  for (const group of NAV) {
    for (const item of group.items) {
      if (item.show(ctx)) out.push({ href: item.href, label: item.label, icon: item.icon, section: group.section });
      for (const child of item.children ?? []) {
        if (child.show(ctx)) out.push({ href: child.href, label: child.label, icon: child.icon, section: item.label });
      }
    }
  }
  return out;
}
