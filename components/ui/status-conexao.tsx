'use client'

import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'

/**
 * (WEB-02) Faixa de estado do computador do escritório.
 *
 * POR QUE EXISTE: desde a mudança de arquitetura de 26/09, a web guarda só o que foi PAGO e
 * pergunta o resto ao Desktop, ao vivo. Isso cria uma classe de estado que a web nunca teve —
 * "o dado existe, mas não consigo ver agora" — e a regra da casa é:
 *
 *    NUNCA dizer "não existe" quando a verdade é "não consigo ver agora".
 *
 * Não é preciosismo: a tela do Desktop já mentiu três vezes, a aba Arquivos já "apareceu e sumiu"
 * (DT-17), e apontar uma empresa para pasta vazia já apagou `nf_files`. Aqui, confundir ausência
 * com indisponibilidade faria o contador achar que perdeu nota fiscal.
 *
 * ⚠️ COMPONENTE NOVO NO DS — o Design System não tem Alert/Banner (só AlertDialog, que é modal).
 * Entrou aqui porque toda tela que depende do Desktop vai usá-lo. Precisa do aval do Paulo.
 */

export type EstadoDaConexao = {
  /** O Desktop respondeu com dados. */
  desktop_ok?: boolean
  /** Por que não respondeu: `app desatualizado`, `nenhum computador conectado`, … */
  desktop_motivo?: string
  /** Respondeu, mas só parte dos computadores. */
  parcial?: boolean
  responderam?: number
  consultados?: number
}

/** O app registra `fiscerto://` (e `hubfiscal://` por compatibilidade) — mesmo truque da tela de certificados. */
const PROTOCOLO_DESKTOP = 'fiscerto://'

type Tom = 'warning' | 'danger' | 'info'

/**
 * ⚠️ Usar `--surface-*` e `--on-*`, NUNCA a escala crua (`--warning-50`).
 *
 * A escala crua NÃO é redefinida no bloco `.dark` do DS — só os semânticos são. Minha primeira
 * versão usava a escala e teria ficado claro-sobre-claro no tema escuro, ilegível. O padrão aqui é
 * o mesmo do `Badge`: superfície semântica + texto semântico + borda por `color-mix`.
 */
const TONS: Record<Tom, { fundo: string; borda: string; texto: string; ponto: string }> = {
  warning: {
    fundo: 'var(--surface-warning)',
    borda: 'color-mix(in oklab, var(--warning-600) 25%, transparent)',
    texto: 'var(--on-warning)', ponto: 'var(--warning-500)',
  },
  danger: {
    fundo: 'var(--surface-danger)',
    borda: 'color-mix(in oklab, var(--danger-600) 25%, transparent)',
    texto: 'var(--on-danger)', ponto: 'var(--danger-500)',
  },
  info: {
    fundo: 'var(--surface-info)',
    borda: 'color-mix(in oklab, var(--info-600) 25%, transparent)',
    texto: 'var(--on-info)', ponto: 'var(--info-500)',
  },
}

/**
 * Traduz o estado técnico na frase que o contador entende. Ele não sabe o que é WebSocket, nem
 * precisa: o que ele sabe é se o computador do escritório está ligado.
 */
function descrever(estado: EstadoDaConexao): { tom: Tom; titulo: string; detalhe: string } | null {
  // AUSENTE não é FALSO. Um flow que ainda não manda o campo (ou uma resposta antiga em cache) não
  // pode virar "computador desligado" — foi exatamente o que apareceu na tela do Paulo em 26/09:
  // a faixa dizia desligado enquanto a lista mostrava 2.011 notas. Só `false` explícito acusa.
  if (estado.desktop_ok !== false && !estado.parcial) return null

  if (estado.desktop_ok && estado.parcial) {
    return {
      tom: 'warning',
      titulo: 'Você está vendo uma parte das notas',
      detalhe:
        `${estado.responderam ?? 0} de ${estado.consultados ?? 0} computadores do escritório ` +
        'responderam. O resto aparece quando os outros estiverem ligados.',
    }
  }

  const motivo = (estado.desktop_motivo ?? '').toLowerCase()

  if (motivo.includes('desatualizado')) {
    return {
      tom: 'info',
      titulo: 'O app do escritório está desatualizado',
      detalhe: 'Atualize o Fiscerto no computador para ver as notas e os produtos por aqui.',
    }
  }

  return {
    tom: 'warning',
    titulo: 'O computador do escritório está desligado',
    detalhe:
      'Você está vendo apenas o que já foi auditado. Ligue o app para ver as notas e os ' +
      'produtos desta empresa.',
  }
}

export function StatusConexao({ estado, className }: { estado: EstadoDaConexao; className?: string }) {
  const d = descrever(estado)
  if (!d) return null

  const cores = TONS[d.tom]

  return (
    <div
      className={`flex items-start gap-3 rounded-[var(--radius-md)] border px-3 py-2.5 ${className ?? ''}`}
      style={{ background: cores.fundo, borderColor: cores.borda, color: cores.texto }}
      role="status"
    >
      <span
        aria-hidden
        className="mt-1.5 size-2 shrink-0 rounded-full"
        style={{ background: cores.ponto }}
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{d.titulo}</p>
        <p className="text-xs opacity-90">{d.detalhe}</p>
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          window.location.href = PROTOCOLO_DESKTOP
        }}
      >
        <Icon name="external" size={12} /> Abrir o app
      </Button>
    </div>
  )
}
