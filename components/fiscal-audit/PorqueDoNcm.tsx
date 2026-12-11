'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

/**
 * (POR-03) O "por quê" do NCM — a explicação que o contador pode ler, citar e contestar.
 *
 * NASCEU DO COLORAU. A auditoria passa a dizer 3203.00.30 (preparação corante) onde quase todo o
 * mercado declara 2103.90.21 (tempero). Sem explicação, o contador conclui que o sistema errou.
 * Com a Solução de Consulta na mão, a correção vira o maior valor da auditoria: mostra o que ele
 * não sabia.
 *
 * ⛔ NÃO CONFUNDIR COM O MÉTODO. O "como" (memória, regra, GTIN, busca) é sigiloso e continua só
 * para o admin — é o Ajuste 1, e o `audit-method-strip` do proxy existe para isso. O "por quê"
 * (norma, texto da NCM, critério técnico) é PÚBLICO, inclusive no relatório. São campos
 * diferentes, com públicos diferentes, e este componente só mostra o segundo.
 *
 * O fundamento nunca decide nada: ele explica o que o motor já decidiu.
 */

export interface PorqueDoNcm {
  /** produto · regra · codigo · automatico · nenhum */
  origem?: string | null
  fund_id?: number | null
  codigo?: string | null
  tipo?: string | null
  resumo?: string | null
  texto?: string | null
  referencia?: string | null
  link?: string | null
  contraria_costume?: boolean | null
  /** true = é só a descrição da NCM, ninguém conferiu. É o que libera o "Solicitar porquê". */
  generico?: boolean | null
}

const TIPO_LABEL: Record<string, string> = {
  solucao_consulta: 'Solução de Consulta',
  texto_ncm: 'Texto da NCM',
  criterio_tecnico: 'Critério técnico',
  pergunta: 'Falta informação',
}

/** ~90 caracteres é o que cabe na linha sem empurrar o resto da tela. */
function resumir(texto: string, limite = 90): string {
  if (texto.length <= limite) return texto
  const corte = texto.slice(0, limite)
  const espaco = corte.lastIndexOf(' ')
  return (espaco > 40 ? corte.slice(0, espaco) : corte) + '…'
}

export function PorqueCell({
  porque,
  onSolicitar,
  solicitadoEm,
}: {
  porque?: PorqueDoNcm | null
  /** Sem esta função, o botão não aparece (a tela que não sabe pedir, não oferece). */
  onSolicitar?: () => void
  /** Já pediram: a célula diz isso em vez de oferecer de novo. */
  solicitadoEm?: string | null
}) {
  const [aberto, setAberto] = useState(false)

  if (!porque || porque.origem === 'nenhum' || !porque.resumo) {
    // Item sem NCM decidido não tem o que explicar — e inventar frase aqui seria pior que o vazio.
    return onSolicitar ? (
      <Button variant="ghost" size="sm" onClick={onSolicitar}>
        Solicitar porquê
      </Button>
    ) : null
  }

  const generico = porque.generico === true

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        {porque.contraria_costume && (
          // O aviso mais importante da tela: sem ele, o contador lê a correção como erro nosso.
          <Badge variant="warning">Contraria o costume do mercado</Badge>
        )}
        <span className="text-[12.5px] text-[var(--text-secondary)]">{resumir(porque.resumo)}</span>
        <Button variant="link" size="sm" className="h-auto p-0 text-[12.5px]" onClick={() => setAberto(true)}>
          Saiba mais
        </Button>
        {generico && onSolicitar && !solicitadoEm && (
          <Button variant="ghost" size="sm" onClick={onSolicitar}>
            Solicitar porquê
          </Button>
        )}
        {solicitadoEm && (
          <span className="text-[11.5px] text-[var(--text-tertiary)]">
            Porquê solicitado em {solicitadoEm}
          </span>
        )}
      </div>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Por que este NCM</DialogTitle>
            <DialogDescription>
              {generico
                ? // Dizer que é genérico é parte do trabalho: vender a descrição da NCM como
                  // parecer conferido seria prometer o que ninguém revisou.
                  'Ainda não há um fundamento escrito para este produto. Abaixo, a descrição oficial do código na nomenclatura.'
                : 'Explicação técnica da classificação. Não revela como o sistema chegou ao código.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {porque.tipo && <Badge variant="neutral">{TIPO_LABEL[porque.tipo] ?? porque.tipo}</Badge>}
              {porque.contraria_costume && (
                <Badge variant="warning">Contraria o costume do mercado</Badge>
              )}
            </div>

            {/* Texto PURO, nunca HTML: o conteúdo é editado por gente na tela de admin. */}
            <p className="whitespace-pre-line text-[13px] leading-relaxed">{porque.texto}</p>

            {porque.referencia && (
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                Fundamento: {porque.referencia}
              </p>
            )}
            {porque.link && (
              <a
                href={porque.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12.5px] text-[var(--text-link)] hover:underline"
              >
                Abrir a norma no site oficial
              </a>
            )}

            {generico && onSolicitar && !solicitadoEm && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setAberto(false)
                  onSolicitar()
                }}
              >
                Solicitar porquê para este produto
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
