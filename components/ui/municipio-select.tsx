'use client'

import * as React from 'react'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { acharMunicipio, municipiosByUf } from '@/lib/municipios'

/**
 * Seleção de município SEMPRE por lista (com busca), dependente da UF.
 * Regra do projeto: nunca campo aberto de município em lugar nenhum.
 * Guarda o NOME do município (compatível com `company_municipio` texto).
 *
 * U7.3 — o valor que CHEGA é normalizado antes de casar com a lista. Nome vindo de fora do
 * formulário (sincronizado do Desktop, importado de XML, gravado por versão antiga) pode ter
 * acento, caixa ou espaço diferentes; sem isto o combobox não achava opção nenhuma e o município
 * **sumia da tela**, sem erro e sem aviso — e quem abrisse o cadastro veria um campo vazio onde
 * havia um dado correto.
 */
interface MunicipioSelectProps {
  uf: string | null | undefined
  value: string | null
  onValueChange: (v: string) => void
  disabled?: boolean
}

export function MunicipioSelect({
  uf,
  value,
  onValueChange,
  disabled,
}: MunicipioSelectProps) {
  const options: ComboboxOption<string>[] = React.useMemo(
    () =>
      municipiosByUf(uf).map((m) => ({
        value: m.nome,
        label: m.nome,
        searchText: m.nome,
      })),
    [uf],
  )

  // Município depende do Estado: se o valor atual não pertence à UF, limpa.
  //
  // ⚠️ U7.3 — antes esta comparação era exata, e isso APAGAVA dado bom: um nome guardado com
  // acento ou caixa diferentes ("SAO PAULO", "Sao Paulo") não casava com nenhuma opção, o efeito
  // chamava `onValueChange('')` e, ao salvar, o município ia embora. Silencioso: nenhum erro,
  // nenhum aviso, e a pessoa nem sabia que o campo tinha vindo preenchido.
  //
  // Agora: primeiro tenta reconhecer o nome (sem acento/caixa). Reconheceu? **corrige** para a
  // grafia oficial. Não reconheceu, ou é de outra UF? Aí sim limpa — que é o comportamento certo
  // quando o usuário troca o estado.
  React.useEffect(() => {
    if (!uf || !value) return
    if (options.some((o) => o.value === value)) return
    const canonico = acharMunicipio(uf, value)
    onValueChange(canonico ? canonico.nome : '')
  }, [uf, value, options, onValueChange])

  return (
    <Combobox
      options={options}
      value={value || null}
      onValueChange={(v) => onValueChange(v ?? '')}
      placeholder={uf ? 'Selecionar município…' : 'Escolha a UF primeiro'}
      searchPlaceholder="Buscar município…"
      emptyText={uf ? 'Nenhum município para esta UF' : 'Escolha a UF primeiro'}
      disabled={disabled || !uf}
    />
  )
}
