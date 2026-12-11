/**
 * Exportação CSV client-side (apresentação — sem regra de negócio).
 * Honra colunas visíveis, rótulos personalizados e ordem (vindos da visão salva).
 * Delimitador ';' + BOM UTF-8 para abrir corretamente no Excel pt-BR.
 */

export interface CsvColumn<T> {
  /** Rótulo no cabeçalho (já é o nome personalizado da coluna, quando houver). */
  label: string
  /** Extrai o valor "cru" da linha para aquela coluna. */
  value: (row: T) => string | number | null | undefined
}

function escapeCsv(v: string | number | null | undefined): string {
  const s = v == null ? '' : String(v)
  // Aspas quando houver separador, aspas ou quebra de linha.
  if (/[";\n\r,]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function toCsv<T>(
  rows: T[],
  columns: CsvColumn<T>[],
  opts?: { delimiter?: string }
): string {
  const d = opts?.delimiter ?? ';'
  const header = columns.map((c) => escapeCsv(c.label)).join(d)
  const body = rows
    .map((r) => columns.map((c) => escapeCsv(c.value(r))).join(d))
    .join('\r\n')
  const BOM = '﻿'
  return `${BOM}${header}${rows.length ? '\r\n' + body : ''}`
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
