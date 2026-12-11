'use client'

import * as React from 'react'
import { toast } from 'sonner'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MaskedInput } from '@/components/ui/masked-input'
import { MunicipioSelect } from '@/components/ui/municipio-select'
import { Spinner } from '@/components/ui/spinner'
import { api } from '@/lib/api'
import { acharMunicipio, municipioPorCodigo } from '@/lib/municipios'
import {
  cepCompleto,
  formatarEndereco,
  normalizarCep,
  parseEndereco,
  type PartesEndereco,
} from '@/lib/endereco'

/**
 * U7.4 — endereço em campos separados, com busca por CEP.
 *
 * Antes: um `<Input>` de texto livre. A pessoa digitava rua, número, bairro e cidade na mão, e o
 * município virava mais um texto solto — fora da lista canônica do U7.3.
 *
 * Agora: digita o CEP, o resto vem preenchido, e o município cai na lista canônica.
 *
 * ⚠️ O banco continua com **um campo só** (`company_endereco`). Este componente junta na hora de
 * salvar e separa na hora de abrir. O formato que ele escreve volta inteiro; texto que veio de
 * outro lugar vai **inteiro para "Logradouro"** — nada se perde, mesmo quando a separação não é
 * possível. Ter os campos separados no banco é mudança de schema **e** de contrato com o Desktop
 * (§7): é o próximo passo, não algo escondido aqui.
 *
 * O componente é **controlado**: quem manda no `company_endereco`, na UF e no município continua
 * sendo o formulário. Aqui não há estado escondido que possa divergir do que será salvo.
 */

interface EnderecoFieldsProps {
  /** O `company_endereco` inteiro, como está no banco. */
  value: string
  onValueChange: (texto: string) => void
  uf: string | null | undefined
  onUfChange: (uf: string) => void
  municipio: string | null | undefined
  onMunicipioChange: (municipio: string) => void
  disabled?: boolean
  /** CEP (só dígitos) para semear o campo — ex.: veio do enriquecimento por CNPJ. Não dispara busca. */
  cepInicial?: string
}

interface RespostaCep {
  ok?: boolean
  message?: string
  logradouro?: string
  bairro?: string
  cidade?: string
  uf?: string
  /** Código IBGE do município. Já vem normalizado pelo flow — mas linhas de cache
   *  gravadas antes de 31/08 podem trazer o objeto cru da fonte ({city, state}). */
  ibge?: string | number | { city?: string } | null
}

export function EnderecoFields({
  value,
  onValueChange,
  uf,
  onUfChange,
  municipio,
  onMunicipioChange,
  disabled,
  cepInicial,
}: EnderecoFieldsProps) {
  const [cep, setCep] = React.useState('')
  const [buscando, setBuscando] = React.useState(false)

  // Semeia o CEP quando vem de fora (ex.: enriquecimento por CNPJ). Não dispara busca — o
  // logradouro/bairro já vêm preenchidos junto; aqui é só mostrar o CEP.
  React.useEffect(() => {
    if (cepInicial) setCep(cepInicial)
  }, [cepInicial])

  // As partes são DERIVADAS do texto, não copiadas para estado próprio. Guardar uma cópia criaria
  // duas verdades — e a que aparece na tela acabaria diferente da que vai para o banco.
  const partes = React.useMemo(() => parseEndereco(value), [value])

  const mudarParte = (campo: keyof PartesEndereco, novo: string) => {
    onValueChange(formatarEndereco({ ...partes, [campo]: novo }))
  }

  const buscarCep = async (valorCep: string) => {
    const limpo = normalizarCep(valorCep)
    if (!cepCompleto(limpo)) return
    setBuscando(true)
    try {
      const r = await api.get<RespostaCep>(`/cep-lookup?cep=${limpo}`)
      if (!r?.ok) {
        toast.warning(r?.message || 'CEP não encontrado. Preencha à mão.')
        return
      }
      // O CEP dá rua e bairro. Número e complemento são de quem preenche — o CEP não os conhece,
      // e sobrescrever o que a pessoa já digitou seria apagar o trabalho dela.
      onValueChange(
        formatarEndereco({
          ...partes,
          logradouro: r.logradouro || partes.logradouro,
          bairro: r.bairro || partes.bairro,
        }),
      )
      if (r.uf) onUfChange(r.uf)
      // Município pelo código IBGE quando vier (não depende de grafia); senão pelo nome, casado
      // contra a lista canônica — nunca gravando o texto cru da fonte externa.
      // Aceita string ou o objeto antigo do cache — sem isso, uma linha de cache velha faria o
      // caminho por código IBGE falhar em silêncio e cair no plano B.
      const codigo =
        r.ibge && typeof r.ibge === 'object' ? (r.ibge.city ?? null) : (r.ibge ?? null)
      const canonico =
        municipioPorCodigo(codigo) ?? acharMunicipio(r.uf ?? uf, r.cidade)
      if (canonico) onMunicipioChange(canonico.nome)
      toast.success('Endereço preenchido pelo CEP. Confira o número e o complemento.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Falha ao buscar o CEP')
    } finally {
      setBuscando(false)
    }
  }

  return (
    <div className="hf-grid-2 col-span-full">
      <Field
        label="CEP"
        hint="Digite o CEP para preencher o endereço automaticamente."
      >
        <div className="flex items-center gap-2">
          <MaskedInput
            mask="cep"
            value={cep}
            disabled={disabled || buscando}
            onValueChange={({ raw, formatted }) => {
              setCep(formatted)
              // Busca sozinha ao completar os 8 dígitos: pedir um clique a mais depois de já ter
              // digitado o CEP inteiro é trabalho sem motivo.
              if (cepCompleto(raw)) void buscarCep(raw)
            }}
          />
          {buscando && <Spinner size={12} />}
        </div>
      </Field>

      <Field label="Logradouro">
        <Input
          value={partes.logradouro}
          disabled={disabled}
          onChange={(e) => mudarParte('logradouro', e.target.value)}
        />
      </Field>

      <Field label="Número">
        <Input
          value={partes.numero}
          disabled={disabled}
          onChange={(e) => mudarParte('numero', e.target.value)}
        />
      </Field>

      <Field label="Complemento">
        <Input
          value={partes.complemento}
          disabled={disabled}
          onChange={(e) => mudarParte('complemento', e.target.value)}
        />
      </Field>

      <Field label="Bairro">
        <Input
          value={partes.bairro}
          disabled={disabled}
          onChange={(e) => mudarParte('bairro', e.target.value)}
        />
      </Field>

      <Field label="Município">
        <MunicipioSelect
          uf={uf}
          value={municipio ?? null}
          onValueChange={onMunicipioChange}
          disabled={disabled}
        />
      </Field>
    </div>
  )
}
