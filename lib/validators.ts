export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(slug) || /^[a-z0-9]$/.test(slug)
}

export function sanitizeSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]/g, '')
}

/** Valida CNPJ pelos dígitos verificadores. Aceita com ou sem máscara. */
export function isValidCNPJ(value: string): boolean {
  const cnpj = (value || '').replace(/\D/g, '')
  if (cnpj.length !== 14) return false
  if (/^(\d)\1{13}$/.test(cnpj)) return false // todos os dígitos iguais

  const calcDigit = (len: number): number => {
    let sum = 0
    let pos = len - 7
    for (let i = len; i >= 1; i--) {
      sum += parseInt(cnpj.charAt(len - i), 10) * pos--
      if (pos < 2) pos = 9
    }
    const result = sum % 11
    return result < 2 ? 0 : 11 - result
  }

  if (calcDigit(12) !== parseInt(cnpj.charAt(12), 10)) return false
  if (calcDigit(13) !== parseInt(cnpj.charAt(13), 10)) return false
  return true
}

/**
 * Valida CPF pelos dígitos verificadores. Aceita com ou sem máscara.
 * Rejeita sequências repetidas (111.111.111-11 passa no cálculo mas não existe).
 */
export function isValidCPF(value: string): boolean {
  const cpf = (value || '').replace(/\D/g, '')
  if (cpf.length !== 11) return false
  if (/^(\d)\1{10}$/.test(cpf)) return false

  const digito = (ate: number): number => {
    let soma = 0
    for (let i = 0; i < ate; i++) soma += parseInt(cpf.charAt(i), 10) * (ate + 1 - i)
    const resto = (soma * 10) % 11
    return resto === 10 ? 0 : resto
  }

  return digito(9) === parseInt(cpf.charAt(9), 10) &&
         digito(10) === parseInt(cpf.charAt(10), 10)
}

/** Aceita CPF (11 dígitos) ou CNPJ (14). Qualquer outro tamanho é inválido. */
export function isValidCpfOuCnpj(value: string): boolean {
  const d = (value || '').replace(/\D/g, '')
  if (d.length === 11) return isValidCPF(d)
  if (d.length === 14) return isValidCNPJ(d)
  return false
}

/**
 * DDDs que existem de verdade no Brasil. A lista fechada é o ponto: o erro mais comum é
 * digitar o número sem DDD — aí os dois primeiros dígitos viram um DDD inexistente (20, 23, 30…)
 * que passaria em qualquer checagem que só olhe o tamanho.
 */
export const DDDS_VALIDOS = [
  11, 12, 13, 14, 15, 16, 17, 18, 19,
  21, 22, 24, 27, 28,
  31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49,
  51, 53, 54, 55,
  61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79,
  81, 82, 83, 84, 85, 86, 87, 88, 89,
  91, 92, 93, 94, 95, 96, 97, 98, 99,
]

/**
 * Telefone brasileiro: DDD real + 8 (fixo) ou 9 (celular) dígitos.
 * Celular de 9 dígitos precisa começar com 9 (regra da Anatel).
 */
export function isValidTelefoneBR(value: string): boolean {
  const d = (value || '').replace(/\D/g, '')
  if (d.length !== 10 && d.length !== 11) return false
  if (!DDDS_VALIDOS.includes(parseInt(d.slice(0, 2), 10))) return false
  if (d.length === 11 && d.charAt(2) !== '9') return false
  return true
}
