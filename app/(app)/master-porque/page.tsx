'use client'

/**
 * (POR-05/POR-06) Pedidos de "porquê" — só admin master.
 *
 * O contador pede a explicação de um produto; aqui a equipe responde UMA vez. A resposta liga o
 * fundamento ao PRODUTO, então a próxima auditoria de qualquer empresa já nasce explicada — e
 * ninguém precisa responder de novo.
 *
 * Por isso a fila vem AGRUPADA por produto + NCM, e não pedido a pedido: o mesmo colorau pedido
 * por oito escritórios é um trabalho, não oito. A ordem é por quantos pediram, depois pelo mais
 * antigo — quem esperou mais não fica para sempre atrás de quem chegou agora.
 *
 * ⛔ O texto do fundamento nunca pode contar COMO o motor decidiu. A guarda não está nesta tela:
 * é um gatilho no banco (POR-07), que recusa a gravação. A tela só mostra o motivo da recusa.
 *
 * O portão de verdade é o `if-master-admin` dos 3 flows. Esta tela apenas não mostra nada a quem
 * não é master.
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/page-header'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup } from '@/components/ui/toggle-group'

interface Sugestao {
  fund_id: number
  codigo: string
  resumo: string
}

interface Pedido {
  pedido_id: string
  produto_norm: string
  ncm: string | null
  ncm_descricao: string | null
  pedidos: number
  escritorios: number
  primeiro_pedido: string
  comentario: string | null
  sugestoes: Sugestao[]
}

const POR_PAGINA = 25

export default function MasterPorquePage() {
  const { user } = useAuth()
  const router = useRouter()

  const [status, setStatus] = useState<'aberto' | 'respondido' | 'descartado'>('aberto')
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [total, setTotal] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)

  const [alvo, setAlvo] = useState<Pedido | null>(null)
  const [salvando, setSalvando] = useState(false)
  // Responder tem dois caminhos: reaproveitar um fundamento que já existe (o barato e o mais
  // comum) ou escrever um novo. Reusar é o padrão justamente para a base não encher de textos
  // quase iguais para o mesmo código.
  const [fundEscolhido, setFundEscolhido] = useState<number | null>(null)
  const [resumo, setResumo] = useState('')
  const [texto, setTexto] = useState('')
  const [referencia, setReferencia] = useState('')
  const [link, setLink] = useState('')
  const [contraria, setContraria] = useState(false)
  const [valeParaONcm, setValeParaONcm] = useState(false)

  useEffect(() => {
    if (user && !user.user_is_master_admin) router.push('/dashboard')
  }, [user, router])

  const carregar = useCallback(() => {
    setCarregando(true)
    const p = new URLSearchParams({
      status,
      page: String(pagina),
      page_size: String(POR_PAGINA),
    })
    if (busca.trim()) p.set('search', busca.trim())
    api
      .get<{ pedidos: Pedido[]; total: number }>(`/admin/porque-pedidos?${p.toString()}`)
      .then((r) => {
        setPedidos(r.pedidos ?? [])
        setTotal(r.total ?? 0)
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Erro ao carregar os pedidos'))
      .finally(() => setCarregando(false))
  }, [status, pagina, busca])

  useEffect(() => {
    carregar()
  }, [carregar])

  function abrir(p: Pedido) {
    setAlvo(p)
    setFundEscolhido(p.sugestoes?.[0]?.fund_id ?? null)
    setResumo('')
    setTexto('')
    setReferencia('')
    setLink('')
    setContraria(false)
    setValeParaONcm(false)
  }

  async function responder() {
    if (!alvo) return
    // Escrever um fundamento novo exige resumo E texto: resumo sozinho vira uma frase solta na
    // tela do contador, sem a explicação que justifica a correção.
    if (!fundEscolhido && (!resumo.trim() || !texto.trim())) {
      toast.error('Escolha um fundamento existente ou escreva resumo e texto.')
      return
    }
    setSalvando(true)
    try {
      const r = await api.post<{ ok: boolean; pedidos_fechados: number; produtos_ligados: number }>(
        '/admin/porque-responder',
        {
          produto_norm: alvo.produto_norm,
          ncm: alvo.ncm,
          fund_id: fundEscolhido ?? undefined,
          resumo: resumo.trim() || undefined,
          texto: texto.trim() || undefined,
          referencia: referencia.trim() || undefined,
          link: link.trim() || undefined,
          contraria_costume: contraria,
          vale_para_o_ncm: valeParaONcm,
        },
      )
      toast.success(
        `Respondido: ${r.pedidos_fechados} pedido(s) fechado(s), ${r.produtos_ligados} produto(s) ligado(s).`,
      )
      setAlvo(null)
      carregar()
    } catch (e) {
      // O gatilho do banco recusa texto que cite o método, e a mensagem dele diz qual palavra foi.
      toast.error(e instanceof Error ? e.message : 'Não foi possível responder')
    } finally {
      setSalvando(false)
    }
  }

  async function descartar(p: Pedido) {
    const motivo = window.prompt('Motivo do descarte (duplicado, sem sentido…):')
    if (motivo === null) return
    try {
      await api.post('/admin/porque-descartar', { pedido_id: p.pedido_id, motivo })
      toast.success('Pedido descartado.')
      carregar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível descartar')
    }
  }

  const colunas: DataTableColumn<Pedido>[] = [
    {
      key: 'produto',
      header: 'Produto',
      cell: (p) => (
        <div className="min-w-0">
          <div className="font-medium">{p.produto_norm}</div>
          <div className="text-xs text-[var(--text-secondary)]">
            {p.ncm ? `NCM ${p.ncm}` : 'sem NCM decidido'}
            {p.ncm_descricao ? ` · ${p.ncm_descricao}` : ''}
          </div>
          {p.comentario && (
            <div className="text-xs text-[var(--text-tertiary)]">“{p.comentario}”</div>
          )}
        </div>
      ),
    },
    {
      key: 'quantos',
      header: 'Pedidos',
      width: 120,
      sortValue: (p) => p.pedidos,
      cell: (p) => (
        <span className="hf-tabular text-[13px]">
          {p.pedidos} · {p.escritorios} escritório(s)
        </span>
      ),
    },
    {
      key: 'desde',
      header: 'Desde',
      width: 120,
      cell: (p) => (
        <span className="hf-tabular text-[13px]">
          {p.primeiro_pedido ? new Date(p.primeiro_pedido).toLocaleDateString('pt-BR') : '—'}
        </span>
      ),
    },
    {
      key: 'acoes',
      header: '',
      width: 180,
      align: 'right',
      cell: (p) =>
        status === 'aberto' ? (
          <div className="flex justify-end gap-1">
            <Button size="sm" onClick={() => abrir(p)}>
              Responder
            </Button>
            <Button size="sm" variant="ghost" onClick={() => descartar(p)}>
              Descartar
            </Button>
          </div>
        ) : null,
    },
  ]

  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA))

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pedidos de porquê"
        description="Explicações de NCM pedidas pelos contadores. Responder uma vez vale para todas as empresas."
      />

      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          value={status}
          onValueChange={(v) => {
            if (v) {
              setStatus(v as typeof status)
              setPagina(1)
            }
          }}
          options={[
            { value: 'aberto', label: 'Abertos' },
            { value: 'respondido', label: 'Respondidos' },
            { value: 'descartado', label: 'Descartados' },
          ]}
        />
        <Input
          className="max-w-xs"
          placeholder="Buscar produto..."
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value)
            setPagina(1)
          }}
        />
        <Button variant="outline" size="sm" onClick={carregar}>
          Atualizar
        </Button>
      </div>

      {carregando ? (
        <Spinner />
      ) : (
        <>
          <DataTable
            data={pedidos}
            columns={colunas}
            rowKey={(p) => p.pedido_id}
            empty="Nenhum pedido neste filtro."
          />
          {paginas > 1 && (
            <div className="flex items-center justify-between text-[13px]">
              <span>
                {total} pedido(s) · página {pagina} de {paginas}
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
                  Anterior
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagina >= paginas}
                  onClick={() => setPagina((p) => p + 1)}
                >
                  Próxima
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Dialog open={!!alvo} onOpenChange={(o) => !o && setAlvo(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Responder: {alvo?.produto_norm}</DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <p className="text-[13px] text-[var(--text-secondary)]">
              {alvo?.ncm ? `NCM decidido: ${alvo.ncm}` : 'Este item não teve NCM decidido.'}
              {alvo?.ncm_descricao ? ` — ${alvo.ncm_descricao}` : ''}
            </p>

            {(alvo?.sugestoes?.length ?? 0) > 0 && (
              <div className="space-y-1.5">
                <p className="text-[13px] font-medium">Fundamentos que já existem para este código</p>
                {alvo!.sugestoes.map((s) => (
                  <label key={s.fund_id} className="flex items-start gap-2 text-[13px]">
                    <input
                      type="radio"
                      name="fundamento"
                      checked={fundEscolhido === s.fund_id}
                      onChange={() => setFundEscolhido(s.fund_id)}
                    />
                    <span>
                      <span className="font-medium">{s.codigo}</span> — {s.resumo}
                    </span>
                  </label>
                ))}
                <label className="flex items-center gap-2 text-[13px]">
                  <input
                    type="radio"
                    name="fundamento"
                    checked={fundEscolhido === null}
                    onChange={() => setFundEscolhido(null)}
                  />
                  <span>Escrever um fundamento novo</span>
                </label>
              </div>
            )}

            {fundEscolhido === null && (
              <>
                <Field label="Resumo" required>
                  <Input
                    value={resumo}
                    onChange={(e) => setResumo(e.target.value)}
                    placeholder="Colorau é preparação corante, não tempero (SC COSIT 98.017/2022)"
                  />
                </Field>
                <Field
                  label="Texto"
                  required
                  hint="2 a 5 frases, na linguagem do contador. Não pode citar como o sistema decidiu."
                >
                  <Textarea rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} />
                </Field>
                <Field label="Referência">
                  <Input
                    value={referencia}
                    onChange={(e) => setReferencia(e.target.value)}
                    placeholder="Solução de Consulta COSIT nº 98.017/2022"
                  />
                </Field>
                <Field label="Link oficial">
                  <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://..." />
                </Field>
                <label className="flex items-center gap-2 text-[13px]">
                  <input type="checkbox" checked={contraria} onChange={(e) => setContraria(e.target.checked)} />
                  Contraria o costume do mercado (mostra o aviso ao contador)
                </label>
                <label className="flex items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    checked={valeParaONcm}
                    onChange={(e) => setValeParaONcm(e.target.checked)}
                  />
                  Vale para o código inteiro (qualquer produto que caia nele)
                </label>
              </>
            )}

            <Button className="w-full" onClick={responder} disabled={salvando}>
              {salvando ? 'Salvando...' : 'Responder e fechar os pedidos iguais'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
