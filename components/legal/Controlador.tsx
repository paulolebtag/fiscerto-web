'use client'

/**
 * L3.6 — identificação do controlador nos documentos legais.
 *
 * Os dados vêm do banco (`system_settings`, via `/system-config`), não do código. Duas razões:
 *
 *  1. **Não inventar.** Um documento jurídico com CNPJ errado é pior que um documento
 *     incompleto — ele afirma algo falso sobre quem responde pelos dados. Enquanto os campos
 *     estiverem vazios, esta seção diz que estão pendentes, em vez de exibir um exemplo.
 *  2. Mudar razão social, endereço ou encarregado é preenchimento de formulário, não deploy.
 */

import { useEffect, useState } from 'react'
import { api } from '@/lib/api'

export interface DadosControlador {
  controlador: string
  cnpj: string
  endereco: string
  dpo_email: string
}

export function useControlador(): { dados: DadosControlador | null; carregando: boolean } {
  const [dados, setDados] = useState<DadosControlador | null>(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let atual = true
    const carregar = async () => {
      try {
        const r = await api.get<{ legal?: Partial<DadosControlador> }>(
          '/system-config',
          { auth: false },
        )
        if (!atual) return
        setDados({
          controlador: r.legal?.controlador ?? '',
          cnpj: r.legal?.cnpj ?? '',
          endereco: r.legal?.endereco ?? '',
          dpo_email: r.legal?.dpo_email ?? '',
        })
      } catch {
        // Documento tem de abrir mesmo com o backend fora: o texto vale por si, e só a
        // identificação fica marcada como indisponível.
        if (atual) setDados(null)
      } finally {
        if (atual) setCarregando(false)
      }
    }
    void carregar()
    return () => {
      atual = false
    }
  }, [])

  return { dados, carregando }
}

export function Controlador() {
  const { dados, carregando } = useControlador()

  if (carregando) return <p className="text-[13px] text-[var(--text-secondary)]">Carregando…</p>

  const faltando = !dados?.controlador || !dados?.cnpj
  if (faltando) {
    return (
      <p className="rounded-[var(--radius-sm)] border border-[var(--warning-300)] bg-[var(--warning-50)] px-3 py-2 text-[13px] text-[var(--warning-800)]">
        A identificação do controlador ainda não foi preenchida. Enquanto isso, o contato para
        assuntos de proteção de dados é o canal de suporte dentro do sistema.
      </p>
    )
  }

  return (
    <ul className="hf-lista-legal">
      <li>
        <strong>Controlador:</strong> {dados.controlador}
      </li>
      <li>
        <strong>CNPJ:</strong> <span className="hf-tabular">{dados.cnpj}</span>
      </li>
      {dados.endereco && (
        <li>
          <strong>Endereço:</strong> {dados.endereco}
        </li>
      )}
      <li>
        <strong>Encarregado pelo tratamento de dados (DPO):</strong>{' '}
        {dados.dpo_email ? (
          <a className="text-[var(--primary-600)] underline" href={`mailto:${dados.dpo_email}`}>
            {dados.dpo_email}
          </a>
        ) : (
          'a designar — use o suporte dentro do sistema'
        )}
      </li>
    </ul>
  )
}
