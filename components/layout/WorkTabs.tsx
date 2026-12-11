'use client'

import * as React from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Icon } from '@/components/ui/icon'
import { Tooltip } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { breadcrumbStore } from '@/lib/breadcrumb-store'
import { useTenant } from '@/contexts/TenantContext'
import {
  abaDoCaminho,
  abrir,
  carregar,
  chaveDeArmazenamento,
  fechar,
  mover,
  proximoDestino,
  renomear,
  type Aba,
} from '@/lib/work-tabs'

/**
 * U7.5 — barra de abas de trabalho.
 *
 * Auditar é trabalho de ir e voltar: abre uma auditoria, confere o cadastro da empresa, volta,
 * compara com outra nota. Cada ida dessas custava uma navegação inteira, e o lugar se perdia.
 *
 * DECISÕES QUE VALEM SABER:
 *
 * • **Nem toda página vira aba.** As telas de trabalho (auditoria, empresa, relatório) e as duas
 *   LISTAS a que se volta o tempo todo. Dashboard e configurações ficam de fora: se todo clique
 *   virasse aba, o recurso viraria estorvo.
 *
 * • **O título vem do `breadcrumbStore`** — o mesmo que o U7.6 usa para trocar o UUID pelo nome da
 *   entidade. Reaproveitar significou que **nenhuma página precisou mudar**. O tooltip usa a mesma
 *   fonte, então pairar não dispara requisição nenhuma.
 *
 * • **Guardadas POR TENANT.** É privacidade, não organização: o título carrega o nome da empresa,
 *   e uma chave única faria as abas do cliente A aparecerem ao trocar para o B.
 *
 * • **A ordem é arrastável.** Ordem é memória de trabalho: a pessoa agrupa as auditorias da mesma
 *   empresa e deixa a lista na ponta.
 *
 * • **A faixa rola e tem setas.** Com muitas abas, sem seta só restava o gesto de rolagem
 *   horizontal — que em mouse comum não existe.
 *
 * • **Nada de restaurar scroll/filtro.** Prometeria uma volta fiel que a primeira mudança de dados
 *   quebraria — aba que volta para o lugar errado é pior que aba que volta para o começo.
 */

const FALLBACK: Record<string, string> = {
  auditoria: '/audits',
  empresa: '/companies',
  relatorio: '/relatorios',
  lista: '/dashboard',
}

const ICONE: Record<string, string> = {
  auditoria: 'fileText',
  empresa: 'building',
  relatorio: 'barChart',
  lista: 'layoutGrid', // o DS não tem `list`; `layoutGrid` é o mais próximo de "listagem"
}

export function WorkTabs() {
  const pathname = usePathname()
  const router = useRouter()
  const { selectedTenant } = useTenant()
  const chave = chaveDeArmazenamento(selectedTenant?.tenant_id)

  const [abas, setAbas] = React.useState<Aba[]>([])
  const [arrastada, setArrastada] = React.useState<string | null>(null)
  const [sobre, setSobre] = React.useState<string | null>(null)

  const faixaRef = React.useRef<HTMLDivElement | null>(null)
  const [podeEsquerda, setPodeEsquerda] = React.useState(false)
  const [podeDireita, setPodeDireita] = React.useState(false)

  // Troca de tenant = outro conjunto de abas. Lido no efeito porque `localStorage` não existe no
  // servidor.
  React.useEffect(() => {
    if (!chave) {
      setAbas([])
      return
    }
    try {
      setAbas(carregar(localStorage.getItem(chave)))
    } catch {
      setAbas([])
    }
  }, [chave])

  // Abre a aba da página atual.
  React.useEffect(() => {
    const nova = abaDoCaminho(pathname)
    if (!nova) return
    setAbas((atuais) => abrir(atuais, nova))
  }, [pathname])

  // Acompanha o `breadcrumbStore`: quando a página descobre o nome, a aba passa a mostrá-lo.
  const versao = React.useSyncExternalStore(
    breadcrumbStore.subscribe,
    breadcrumbStore.getVersion,
    () => 0,
  )
  React.useEffect(() => {
    setAbas((atuais) =>
      atuais.reduce((acc, a) => {
        const id = a.href.split('/').pop() ?? ''
        const nome = breadcrumbStore.get(id)
        return nome ? renomear(acc, a.href, nome) : acc
      }, atuais),
    )
  }, [versao])

  // Persiste. Best-effort: em aba anônima o `localStorage` pode recusar, e perder as abas é um
  // aborrecimento — derrubar a tela por causa disso seria bem pior.
  React.useEffect(() => {
    if (!chave) return
    try {
      localStorage.setItem(chave, JSON.stringify(abas))
    } catch {
      /* sem espaço ou modo restrito: segue sem persistir */
    }
  }, [chave, abas])

  // As setas só aparecem quando há o que rolar — seta morta ensina a ignorar seta.
  const medir = React.useCallback(() => {
    const el = faixaRef.current
    if (!el) return
    setPodeEsquerda(el.scrollLeft > 2)
    setPodeDireita(el.scrollLeft + el.clientWidth < el.scrollWidth - 2)
  }, [])

  React.useEffect(() => {
    medir()
    const el = faixaRef.current
    if (!el) return
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [medir, abas])

  const rolar = (dir: -1 | 1) => {
    const el = faixaRef.current
    if (!el) return
    // ~70% da largura visível: avança bastante sem "pular" abas inteiras sem a pessoa ver.
    el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: 'smooth' })
  }

  const fecharAba = (e: React.MouseEvent, href: string) => {
    e.preventDefault()
    e.stopPropagation() // sem isto, fechar também navegaria para a aba
    const eraAtiva = href === pathname
    const tipo = abas.find((a) => a.href === href)?.tipo ?? 'auditoria'
    const destino = proximoDestino(abas, href, FALLBACK[tipo] ?? '/dashboard')
    setAbas((atuais) => fechar(atuais, href))
    if (eraAtiva) router.push(destino)
  }

  const fecharTodas = () => {
    setAbas([])
    // Sai da página que acabou de perder a aba: ficar nela recriaria a aba no próximo render, e
    // "fechar todas" não fecharia nada.
    const atual = abaDoCaminho(pathname)
    if (atual) router.push(FALLBACK[atual.tipo] ?? '/dashboard')
  }

  if (abas.length === 0) return null

  return (
    // `sticky top-12`: a topbar tem `h-12` e é `sticky top-0`, então as abas encaixam abaixo dela
    // e continuam visíveis ao rolar — sem isso sumiam justo no meio de uma lista longa.
    //
    // ⚠️ A BARRA USA A COR DA PÁGINA (`--bg-canvas`), não `--bg-surface`. Estava invertido: a
    // barra saía BRANCA sobre uma página cinza, então toda a sobra à direita das abas virava um
    // bloco branco destacado — parecia aba quebrada. Agora é o padrão de abas de verdade: a barra
    // se funde com a página e a aba ATIVA é que fica "levantada" em branco. Fundo opaco de
    // propósito: transparente deixaria o conteúdo passar por baixo ao rolar.
    <div className="sticky top-12 z-[var(--z-sticky)] flex items-center gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1">
      {podeEsquerda && (
        <button
          type="button"
          aria-label="Rolar abas para a esquerda"
          className="shrink-0 rounded-[var(--radius-sm)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          onClick={() => rolar(-1)}
        >
          <Icon name="chevronLeft" size={13} />
        </button>
      )}

      <div
        ref={faixaRef}
        onScroll={medir}
        // Roda do mouse rola a faixa PARA O LADO. Num mouse comum não existe gesto horizontal —
        // sem isto, quem não tem trackpad só conseguia mover as abas pelas setas.
        // `preventDefault` só quando há transbordo: sem abas escondidas, a roda deve continuar
        // rolando a PÁGINA, como a pessoa espera.
        onWheel={(e) => {
          const el = faixaRef.current
          if (!el || el.scrollWidth <= el.clientWidth) return
          e.preventDefault()
          el.scrollLeft += e.deltaY + e.deltaX
        }}
        className="hf-abas-faixa flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
        role="tablist"
        aria-label="Abas de trabalho"
      >
        {abas.map((a) => {
          const ativa = a.href === pathname
          const alvo = sobre === a.href && arrastada !== a.href
          return (
            <div
              key={a.href}
              role="tab"
              aria-selected={ativa}
              draggable
              onDragStart={(e) => {
                setArrastada(a.href)
                // `move` mostra o cursor certo; sem `setData` o Firefox nem inicia o arrasto.
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', a.href)
              }}
              onDragOver={(e) => {
                e.preventDefault() // sem isto o navegador recusa o "soltar"
                e.dataTransfer.dropEffect = 'move'
                if (sobre !== a.href) setSobre(a.href)
              }}
              onDragLeave={() => setSobre((s) => (s === a.href ? null : s))}
              onDrop={(e) => {
                e.preventDefault()
                const de = arrastada ?? e.dataTransfer.getData('text/plain')
                setArrastada(null)
                setSobre(null)
                if (de) setAbas((atuais) => mover(atuais, de, a.href))
              }}
              onDragEnd={() => {
                setArrastada(null)
                setSobre(null)
              }}
              className={
                'group flex h-7 shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-[12px] ' +
                (ativa
                  ? 'bg-[var(--bg-surface)] font-medium text-[var(--text-primary)] shadow-[inset_0_-2px_0_var(--primary-600)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]') +
                // Marca onde a aba vai cair. Sem isso o arrasto é adivinhação.
                (alvo ? ' ring-1 ring-[var(--primary-600)]' : '')
              }
            >
              {/* `side="bottom"`: a barra fica no TOPO da página e o padrão do DS (`top`) jogava o
                  tooltip para fora da tela.
                  `sideOffset={12}`: o gatilho é o BOTÃO, e o botão termina antes da barra — que
                  ainda tem padding e a faixa de rolagem embaixo. Com o offset padrão (6) o topo
                  do tooltip nascia DENTRO da barra e ficava escondido atrás dela. */}
              <Tooltip content={<DetalhesDaAba aba={a} />} side="bottom" sideOffset={12}>
                <button
                  type="button"
                  className="flex items-center gap-1.5"
                  onClick={() => router.push(a.href)}
                >
                  <Icon name={ICONE[a.tipo] ?? 'fileText'} size={12} />
                  {/* Título longo não pode empurrar as outras abas para fora da tela. */}
                  <span className="max-w-[168px] truncate">{a.titulo}</span>
                </button>
              </Tooltip>
              <Tooltip content="Fechar aba" side="bottom" sideOffset={12}>
                <button
                  type="button"
                  aria-label={`Fechar ${a.titulo}`}
                  className="rounded-[var(--radius-sm)] p-0.5 opacity-0 transition-opacity hover:bg-[var(--bg-subtle)] focus:opacity-100 group-hover:opacity-100"
                  onClick={(e) => fecharAba(e, a.href)}
                >
                  <Icon name="x" size={11} />
                </button>
              </Tooltip>
            </div>
          )
        })}
      </div>

      {podeDireita && (
        <button
          type="button"
          aria-label="Rolar abas para a direita"
          className="shrink-0 rounded-[var(--radius-sm)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          onClick={() => rolar(1)}
        >
          <Icon name="chevronRight" size={13} />
        </button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Ações das abas"
            className="shrink-0 rounded-[var(--radius-sm)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            <Icon name="more" size={13} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={fecharTodas}>
            <Icon name="x" size={12} /> Fechar todas as abas
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/**
 * Conteúdo do tooltip: o que a página já carregou sobre aquela entidade.
 *
 * Vem do `breadcrumbStore` — nenhuma requisição nova ao pairar. Enquanto a página não registrou
 * nada (ou é uma aba recém-restaurada do armazenamento), mostra só o título; um tooltip com
 * "CNPJ: —" seria pior que tooltip nenhum.
 */
function DetalhesDaAba({ aba }: { aba: Aba }) {
  const id = aba.href.split('/').pop() ?? ''
  const linhas = breadcrumbStore.getDetalhes(id)
  if (!linhas?.length) return <span>{aba.titulo}</span>
  return (
    <div className="flex flex-col gap-0.5 text-left">
      <span className="font-medium">{aba.titulo}</span>
      {linhas.map((l) => (
        <span key={l.rotulo} className="text-[11px] opacity-80">
          {l.rotulo}: {l.valor}
        </span>
      ))}
    </div>
  )
}
