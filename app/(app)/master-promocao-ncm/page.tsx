'use client'

/**
 * (v5 #8) Promoção de NCM para a base GLOBAL — só admin master.
 *
 * Cada empresa responde as próprias dúvidas de NCM, e a resposta vale só para ela. Quando duas ou
 * mais empresas respondem o MESMO NCM para o mesmo nome de produto, isso vira candidato a valer
 * para todas. Não entra sozinho: a regra da casa é "selo só com revisão" (a concordância
 * automática errou ~1%). Aqui o master aprova ou recusa, um a um.
 *
 * Aprovar grava a resposta na base global com o selo 'promocao'. Quem respondeu diferente para a
 * própria empresa continua com a sua — a resposta da empresa vem antes da base global.
 *
 * O portão de verdade é o `if-master-admin` do flow API-Master-Promocao-NCM, e quem confere
 * "2+ empresas" e grava é a função do banco (`promocao_decidir`). Esta tela só lista e manda a escolha.
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { Icon } from '@/components/ui/icon'
import { PageHeader } from '@/components/ui/page-header'
import { Pagination } from '@/components/ui/pagination'

interface Candidato {
  nome: string
  nome_norm: string
  ncm: string
  rotulo: string | null
  empresas: number
  ultima_resposta: string | null
  divergentes: { ncm: string; empresas: number }[]
  base_atual: { ncm: string; validado_por: string | null } | null
}

interface Resposta {
  candidatos: Candidato[]
  total: number
}

const POR_PAGINA = 50

const fmtNcm = (s: string) => (s && s.length === 8 ? `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6)}` : s)

export default function MasterPromocaoNcmPage() {
  const { user } = useAuth()
  const router = useRouter()
  const [dados, setDados] = useState<Resposta | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [pagina, setPagina] = useState(1)
  /** Qual candidato está sendo decidido — trava só a linha clicada. */
  const [decidindo, setDecidindo] = useState<string | null>(null)

  useEffect(() => {
    if (user && !user.user_is_master_admin) router.push('/dashboard')
  }, [user, router])

  const carregar = useCallback(() => {
    setCarregando(true)
    api
      .get<Resposta>(`/master-promocao-ncm?page=${pagina}&page_size=${POR_PAGINA}`)
      .then(setDados)
      .catch((e) => {
        setDados(null)
        toast.error(e instanceof Error ? e.message : 'Erro ao carregar os candidatos')
      })
      .finally(() => setCarregando(false))
  }, [pagina])

  useEffect(() => {
    carregar()
  }, [carregar])

  async function decidir(c: Candidato, aprovar: boolean) {
    const chave = `${c.nome_norm}|${c.ncm}`
    setDecidindo(chave)
    try {
      const r = await api.post<{ ok: boolean; erro?: string }>('/master-promocao-ncm', {
        nome_norm: c.nome_norm,
        ncm: c.ncm,
        aprovar,
      })
      if (!r?.ok) {
        toast.warning(r?.erro ?? 'A decisão não foi aceita')
        return
      }
      toast.success(aprovar ? 'Aprovado: agora vale para todas as empresas' : 'Recusado: fica só nas empresas que responderam')
      carregar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Erro ao gravar a decisão')
    } finally {
      setDecidindo(null)
    }
  }

  const colunas: DataTableColumn<Candidato>[] = [
    {
      key: 'nome',
      header: 'Produto',
      cell: (c) => <span className="text-[13px]">{c.nome}</span>,
    },
    {
      key: 'ncm',
      header: 'NCM respondido',
      cell: (c) => (
        <div className="flex flex-col">
          <span className="hf-mono hf-tabular">{fmtNcm(c.ncm)}</span>
          {c.rotulo ? <span className="text-[11px] text-[var(--text-tertiary)]">{c.rotulo}</span> : null}
        </div>
      ),
    },
    {
      key: 'empresas',
      header: 'Empresas',
      align: 'right',
      width: 90,
      cell: (c) => <span className="hf-tabular">{c.empresas}</span>,
    },
    {
      key: 'conflito',
      header: 'Outras respostas',
      cell: (c) =>
        c.divergentes?.length ? (
          <div className="flex flex-wrap gap-1">
            {c.divergentes.map((d) => (
              <Badge key={d.ncm} variant="warning">
                {fmtNcm(d.ncm)} · {d.empresas}
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-[12px] text-[var(--text-tertiary)]">nenhuma</span>
        ),
    },
    {
      key: 'base',
      header: 'Base global hoje',
      cell: (c) =>
        c.base_atual ? (
          <span className="hf-mono hf-tabular text-[12px]">
            {fmtNcm(c.base_atual.ncm)}
            {c.base_atual.validado_por ? ` (${c.base_atual.validado_por})` : ' (sem selo)'}
          </span>
        ) : (
          <span className="text-[12px] text-[var(--text-tertiary)]">não tem</span>
        ),
    },
    {
      key: 'acao',
      header: '',
      align: 'right',
      width: 200,
      cell: (c) => {
        const ocupado = decidindo === `${c.nome_norm}|${c.ncm}`
        return (
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" disabled={ocupado} onClick={() => decidir(c, false)}>
              Recusar
            </Button>
            <Button size="sm" disabled={ocupado} onClick={() => decidir(c, true)}>
              <Icon name="check" size={12} /> Aprovar
            </Button>
          </div>
        )
      },
    },
  ]

  const candidatos = dados?.candidatos ?? []
  const total = dados?.total ?? 0

  return (
    <>
      <PageHeader
        title="Promoção de NCM"
        description="Respostas iguais de 2 ou mais empresas para o mesmo produto. Aprovar faz valer para todas as empresas."
      />
      {!carregando && candidatos.length === 0 ? (
        <EmptyState
          icon={<Icon name="checkCircle" size={24} />}
          title="Nenhum candidato"
          description="Quando duas empresas responderem o mesmo NCM para o mesmo produto, ele aparece aqui."
        />
      ) : (
        <div className="flex flex-col gap-3">
          <DataTable
            data={candidatos}
            columns={colunas}
            rowKey={(c) => `${c.nome_norm}|${c.ncm}`}
            loading={carregando}
            density="comfortable"
          />
          {total > POR_PAGINA ? (
            <Pagination page={pagina} pageSize={POR_PAGINA} total={total} onPageChange={setPagina} />
          ) : null}
        </div>
      )}
    </>
  )
}
