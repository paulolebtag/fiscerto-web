'use client'

import * as React from 'react'

import { Badge } from '@/components/ui/badge'
import { Icon } from '@/components/ui/icon'
import { Spinner } from '@/components/ui/spinner'
import { api } from '@/lib/api'

/**
 * O que a loja **declara** na nota × o que o motor **apurou** — para um produto do catálogo.
 *
 * Pedido do Paulo (01/10): "esse produto foi extraído de uma nota fiscal; o usuário precisa ver
 * qual CEST ele está vendendo e qual seria o correto". O painel do produto já mostrava o lado
 * apurado; faltava o lado declarado, que é o que o contador precisa para agir.
 *
 * TUDO vem pronto do banco (`catalogo_confronto_item`): o confronto, o veredito e a lista de
 * perfis. Aqui não se compara campo nenhum — comparar no front criaria uma segunda régua, e a
 * segunda régua sempre atrasa em relação à do motor.
 *
 * O `fields` chega no MESMO formato do `item_adequacao_detail` da auditoria por XML, por isso a
 * leitura de `applicable` é idêntica à da tela de revisão: campo não aplicável **não é
 * divergência** — foi exatamente essa confusão que fez a auditoria parecer "tudo divergente".
 */

type CampoDoConfronto = {
  field: string
  declared: string | null
  expected: string | null
  applicable: boolean
  ok: boolean
}

type PerfilDeclarado = {
  ncm: string | null
  cest: string | null
  cfop: string | null
  cst: string | null
  pis: string | null
  cofins: string | null
  origem: string | null
  notas: number | null
  primeira_vez: string | null
  ultima_vez: string | null
}

export type ConfrontoDoItem = {
  item_id: string
  esperado_ncm: string | null
  matched: number
  applicable: number
  fields: CampoDoConfronto[]
  declarado: (PerfilDeclarado & { perfis_n: number; perfis: PerfilDeclarado[] }) | null
  veredito: {
    veredito: 'correcao' | 'regressao' | 'todos_errados' | 'todos_certos' | 'sem_veredito'
    ncm_correto: string | null
    perfis: number
    perfis_certos: number
    perfis_errados: number
  } | null
}

/** Como cada veredito se explica para um contador. O texto é o produto, não o enum. */
const VEREDITOS: Record<
  string,
  { rotulo: string; detalhe: string; cor: 'success' | 'danger' | 'warning' | 'neutral' }
> = {
  correcao: {
    rotulo: 'A loja corrigiu',
    detalhe: 'vendia com o código errado e passou a usar o correto',
    cor: 'success',
  },
  regressao: {
    rotulo: 'A loja regrediu',
    detalhe: 'usava o código correto e passou a usar o errado',
    cor: 'danger',
  },
  todos_certos: {
    rotulo: 'Sempre correto',
    detalhe: 'todas as formas declaradas batem com o apurado',
    cor: 'success',
  },
  todos_errados: {
    rotulo: 'Sempre divergente',
    detalhe: 'nenhuma das formas declaradas bate com o apurado',
    cor: 'danger',
  },
}

const fmtData = (d: string | null) =>
  d ? new Date(d).toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' }) : '—'

export function ConfrontoDeclarado({
  itemId,
  tenantId,
}: {
  itemId: string | null
  tenantId: number
}) {
  const [dados, setDados] = React.useState<ConfrontoDoItem | null>(null)
  const [carregando, setCarregando] = React.useState(false)
  const [erro, setErro] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!itemId || !tenantId) {
      setDados(null)
      return
    }
    let cancelado = false
    setCarregando(true)
    setErro(null)
    api
      .get<ConfrontoDoItem>(`/catalogo-confronto-item?item_id=${itemId}&tenant_id=${tenantId}`)
      .then((d) => {
        if (!cancelado) setDados(d)
      })
      .catch((e) => {
        // Sem toast: este bloco é um extra dentro de um painel que já funciona. Um toast
        // vermelho aqui faria o contador achar que a auditoria inteira falhou.
        if (!cancelado) setErro(e instanceof Error ? e.message : 'não consegui carregar')
      })
      .finally(() => {
        if (!cancelado) setCarregando(false)
      })
    return () => {
      cancelado = true
    }
  }, [itemId, tenantId])

  if (!itemId) return null

  if (carregando) {
    return (
      <div className="flex items-center gap-2 py-3 text-[13px] text-[var(--text-secondary)]">
        <Spinner size={12} /> Conferindo o que a loja declara…
      </div>
    )
  }

  if (erro || !dados) {
    return (
      <p className="py-2 text-[12px] text-[var(--text-tertiary)]">
        Não foi possível carregar o confronto com as notas{erro ? ` (${erro})` : ''}.
      </p>
    )
  }

  const perfis = dados.declarado?.perfis ?? []
  const varios = (dados.declarado?.perfis_n ?? 0) > 1
  const v = dados.veredito?.veredito
  // O veredito só aparece quando houve mais de uma forma de declarar. Com um perfil só, dizer
  // "sempre correto" é redundante com a própria tabela e só ocupa espaço.
  const selo = varios && v && VEREDITOS[v] ? VEREDITOS[v] : null

  return (
    <section className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] p-3">
      <header className="mb-2 flex flex-wrap items-center gap-2">
        <Icon name="receipt" size={13} className="text-[var(--text-secondary)]" />
        <h4 className="text-[13px] font-medium">O que a loja declara nas notas</h4>
        {selo ? (
          <Badge variant={selo.cor === 'neutral' ? 'neutral' : selo.cor}>{selo.rotulo}</Badge>
        ) : null}
      </header>

      {selo ? (
        <p className="mb-2 text-[12px] text-[var(--text-secondary)]">
          {selo.detalhe}
          {dados.veredito?.ncm_correto ? ` · correto: ${dados.veredito.ncm_correto}` : ''}
        </p>
      ) : null}

      <table className="w-full text-[12px]">
        <thead>
          <tr className="text-left text-[11px] uppercase text-[var(--text-tertiary)]">
            <th className="py-1 pr-2 font-medium">Campo</th>
            <th className="py-1 pr-2 font-medium">Declarado</th>
            <th className="py-1 pr-2 font-medium">Apurado</th>
            <th className="py-1 font-medium"></th>
          </tr>
        </thead>
        <tbody>
          {dados.fields.map((f) => (
            <tr key={f.field} className="border-t border-[var(--border-subtle)]">
              <td className="py-1 pr-2 font-medium">{f.field}</td>
              <td className="py-1 pr-2 hf-mono">{f.declared ?? '—'}</td>
              <td className="py-1 pr-2 hf-mono">{f.expected ?? '—'}</td>
              <td className="py-1">
                {!f.applicable ? (
                  /* Mesma régua da tela de XML: sem valor apurado não há divergência. Chamar
                     isto de "divergente" é o defeito que a tela de revisão já teve. */
                  <span className="text-[var(--text-tertiary)]">
                    {f.declared != null && f.expected == null
                      ? 'ainda não apurado'
                      : 'sem nota para comparar'}
                  </span>
                ) : f.ok ? (
                  <Badge variant="success">confere</Badge>
                ) : (
                  <Badge variant="danger">diverge</Badge>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {varios ? (
        <div className="mt-3">
          <p className="mb-1 text-[12px] font-medium">
            Este produto foi declarado de {dados.declarado?.perfis_n} formas diferentes
          </p>
          <ul className="flex flex-col gap-1">
            {perfis.map((p, i) => (
              <li
                key={`${p.ncm ?? 'sem'}-${i}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-[var(--text-secondary)]"
              >
                <span className="hf-mono">{p.ncm ?? '—'}</span>
                {p.cest ? <span className="hf-mono">CEST {p.cest}</span> : null}
                <span className="hf-tabular">{(p.notas ?? 0).toLocaleString('pt-BR')} notas</span>
                <span>
                  {fmtData(p.primeira_vez)} a {fmtData(p.ultima_vez)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* O Desktop ainda não manda CFOP, CST, PIS e COFINS (a CAT-04 deixou de fora e exige
          reprocessar os XMLs). Dizer isso é melhor do que deixar quatro traços sem explicação. */}
      {dados.fields.some((f) => !f.applicable && f.declared == null) ? (
        <p className="mt-3 text-[11px] text-[var(--text-tertiary)]">
          CFOP, CST, PIS e COFINS ainda não chegam do computador do contador — por isso aparecem
          sem valor declarado.
        </p>
      ) : null}
    </section>
  )
}
