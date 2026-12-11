/**
 * Pontinho de "tem novidade nesta aba" — DT-12.6-web.
 *
 * Vive dentro do próprio TabsTrigger (que é `relative` no DS): posicionamento absoluto no canto
 * superior direito. Cor de aviso pelo token, tamanho pequeno, sem oscilar o layout.
 */
import { cn } from '@/lib/utils'

export function SeloNovidade({
  visivel,
  className,
  'aria-label': ariaLabel = 'nova atividade',
}: {
  visivel: boolean
  className?: string
  'aria-label'?: string
}) {
  if (!visivel) return null
  return (
    <span
      role="status"
      aria-label={ariaLabel}
      className={cn(
        'pointer-events-none absolute right-0.5 top-0.5 inline-block h-1.5 w-1.5 rounded-full',
        'bg-[var(--warning-600)]',
        className,
      )}
    />
  )
}
