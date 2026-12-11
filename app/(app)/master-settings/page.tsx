import { redirect } from 'next/navigation'

/**
 * Rota antiga das configurações do master, mantida só para links e favoritos já salvos.
 *
 * Ela apontava para `/settings` — que por sua vez redireciona para `/settings/empresa`. Quem
 * clicava em "Configurações globais" caía na tela de Empresa e ficava sem entender por quê.
 * O menu agora vai direto em `/settings/sistema`; aqui o destino foi corrigido para o mesmo
 * lugar, senão o favorito de alguém continuaria levando ao endereço errado.
 *
 * `redirect` do servidor, e não `router.replace` num efeito: o redirecionamento acontece antes
 * de qualquer pintura, sem o piscar de uma tela vazia.
 */
export default function MasterSettingsRedirect() {
  redirect('/settings/sistema')
}
