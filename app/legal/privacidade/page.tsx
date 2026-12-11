import type { Metadata } from 'next'
import Link from 'next/link'
import { Controlador } from '@/components/legal/Controlador'
import { VERSAO_PRIVACIDADE } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Política de Privacidade — Fiscerto',
  description: 'Como o Fiscerto trata dados pessoais.',
}

/**
 * L3.6 — Política de Privacidade.
 *
 * ⚠️ Esta página existia como LINK antes de existir como página: o `lib/legal.ts` apontava para
 * `/legal/privacidade` e a tela de cadastro pedia o aceite — de um documento que dava 404.
 * O aceite ficava registrado em `aceites_termos` referindo-se a um texto que ninguém podia ler.
 *
 * ⚠️ Texto escrito a partir do que o sistema REALMENTE faz (os operadores abaixo são os serviços
 * que o projeto de fato usa, não uma lista genérica). Ainda assim, **deve passar por revisão
 * jurídica antes de valer como peça definitiva** — eu descrevo o sistema, não dou parecer legal.
 */
export default function PrivacidadePage() {
  return (
    <>
      <p className="hf-legal-eyebrow">Versão {VERSAO_PRIVACIDADE}</p>
      <h1 className="hf-legal-h1">Política de Privacidade</h1>
      <p className="hf-legal-lead">
        Esta política explica quais dados pessoais o Fiscerto trata, para quê, com quem
        compartilha e como você exerce seus direitos, nos termos da Lei nº 13.709/2018 (LGPD).
      </p>

      <h2 className="hf-legal-h2">1. Quem é o controlador</h2>
      <Controlador />

      <h2 className="hf-legal-h2">2. Quais dados tratamos</h2>
      <p>
        <strong>Dados de quem usa o sistema:</strong> nome, e-mail, senha (armazenada apenas como
        hash — nunca em texto), e o registro de aceite dos documentos legais (data, versão, IP e
        navegador). Também guardamos data e hora dos acessos.
      </p>
      <p>
        <strong>Dados das empresas cadastradas:</strong> razão social, CNPJ, inscrição estadual,
        endereço, regime tributário e CNAEs. Esses dados são de pessoa jurídica, mas podem
        identificar pessoas naturais no caso de empresário individual.
      </p>
      <p>
        <strong>Documentos fiscais:</strong> notas fiscais eletrônicas enviadas ou baixadas por
        você, com os dados que elas contêm (emitente, destinatário, produtos, valores, impostos).
      </p>
      <p>
        <strong>Dados de pagamento:</strong> registramos valor, data e situação das cobranças.{' '}
        <strong>Não armazenamos dados de cartão</strong> — eles são tratados diretamente pelo
        provedor de pagamento.
      </p>
      <p>
        <strong>Credenciais fiscais (certificado digital e senha da SEFAZ):</strong> ficam{' '}
        <strong>no computador do próprio contador</strong>, no aplicativo Desktop. O sistema web
        guarda apenas a informação de que existem ou não — nunca o conteúdo.
      </p>

      <h2 className="hf-legal-h2">3. Para que usamos e com que base legal</h2>
      <ul className="hf-lista-legal">
        <li>
          <strong>Prestar o serviço contratado</strong> (auditoria fiscal, download de notas,
          relatórios) — execução de contrato, art. 7º, V.
        </li>
        <li>
          <strong>Cobrança e controle de créditos</strong> — execução de contrato e obrigação
          legal (guarda de documentos fiscais e contábeis).
        </li>
        <li>
          <strong>Segurança e prevenção a fraude</strong> (registros de acesso, verificação de
          e-mail) — legítimo interesse, art. 7º, IX.
        </li>
        <li>
          <strong>Medição de uso do site</strong> (analytics) — <strong>consentimento</strong>,
          pedido no banner de cookies. Nada é coletado antes do seu aceite, e você pode recusar
          sem perder acesso a nenhuma funcionalidade.
        </li>
      </ul>

      <h2 className="hf-legal-h2">4. Com quem compartilhamos</h2>
      <p>
        Não vendemos dados. Compartilhamos com operadores que executam partes do serviço em nosso
        nome, cada um limitado ao necessário:
      </p>
      <ul className="hf-lista-legal">
        <li>
          <strong>Provedor de hospedagem da aplicação e do banco de dados</strong> — onde o
          sistema roda e os dados ficam armazenados.
        </li>
        <li>
          <strong>Mercado Pago</strong> — processamento de pagamentos. Recebe os dados necessários
          à cobrança; os dados de cartão são tratados só por ele.
        </li>
        <li>
          <strong>Brevo</strong> — envio de e-mails transacionais (verificação de conta,
          redefinição de senha). Recebe nome e e-mail.
        </li>
        <li>
          <strong>Provedores de modelos de inteligência artificial</strong> — usados na
          classificação fiscal de produtos. Recebem a <strong>descrição do produto</strong> a
          classificar; não recebem seus dados cadastrais nem os das suas empresas.
        </li>
        <li>
          <strong>Google Analytics</strong> — medição de uso, <strong>somente</strong> se você
          aceitou os cookies de análise.
        </li>
        <li>
          <strong>Cloudflare Turnstile</strong> — verificação anti-robô no cadastro.
        </li>
      </ul>
      <p>
        Também compartilhamos quando houver <strong>obrigação legal</strong> ou requisição de
        autoridade competente.
      </p>

      <h2 className="hf-legal-h2">5. Transferência internacional</h2>
      <p>
        Alguns operadores acima processam dados fora do Brasil. Nesses casos a transferência se
        apoia nas hipóteses do art. 33 da LGPD, e escolhemos fornecedores que ofereçam garantias
        de proteção compatíveis.
      </p>

      <h2 className="hf-legal-h2">6. Por quanto tempo guardamos</h2>
      <p>
        Dados de conta e documentos fiscais são mantidos enquanto durar a relação e pelos prazos
        exigidos pela legislação fiscal e contábil. Registros de acesso são guardados pelo prazo
        do Marco Civil da Internet. Encerrada a conta e vencidos os prazos legais, os dados são
        eliminados ou anonimizados.
      </p>

      <h2 className="hf-legal-h2">7. Seus direitos</h2>
      <p>
        Você pode pedir confirmação de tratamento, acesso, correção, anonimização, portabilidade,
        eliminação, informação sobre compartilhamentos e revogação do consentimento. O pedido pode
        ser feito pelo canal indicado na seção 1 ou pelo suporte dentro do sistema; respondemos nos
        prazos da LGPD.
      </p>
      <p>
        A revogação do consentimento de <strong>cookies de análise</strong> é imediata e feita no
        próprio banner, sem falar com ninguém.
      </p>

      <h2 className="hf-legal-h2">8. Segurança</h2>
      <p>
        Adotamos medidas técnicas e administrativas para proteger os dados: transporte cifrado
        (HTTPS), senhas armazenadas apenas como hash, isolamento entre contas, controle de acesso
        por perfil e registro de operações sensíveis. Nenhum sistema é infalível — se ocorrer
        incidente relevante, comunicaremos os titulares e a ANPD, conforme o art. 48.
      </p>

      <h2 className="hf-legal-h2">9. Alterações</h2>
      <p>
        Quando esta política mudar de forma relevante, publicamos a nova versão aqui e pedimos um
        novo aceite dentro do sistema. Cada aceite fica registrado com a versão correspondente.
      </p>

      <p className="hf-legal-rodape">
        <Link href="/legal/termos">Termos de Uso</Link>
      </p>
    </>
  )
}
