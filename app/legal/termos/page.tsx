import type { Metadata } from 'next'
import Link from 'next/link'
import { Controlador } from '@/components/legal/Controlador'
import { VERSAO_TERMOS } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Termos de Uso — Fiscerto',
  description: 'Condições de uso da plataforma Fiscerto.',
}

/**
 * L3.6 — Termos de Uso.
 *
 * ⚠️ Descreve o sistema como ele é hoje (créditos, auditoria assistida por IA, Desktop com as
 * credenciais fiscais locais). **Deve passar por revisão jurídica** antes de valer como peça
 * definitiva — o texto descreve o funcionamento, não substitui parecer.
 */
export default function TermosPage() {
  return (
    <>
      <p className="hf-legal-eyebrow">Versão {VERSAO_TERMOS}</p>
      <h1 className="hf-legal-h1">Termos de Uso</h1>
      <p className="hf-legal-lead">
        Estes termos regem o uso da plataforma Fiscerto. Ao criar uma conta, você declara que os
        leu e concorda com eles.
      </p>

      <h2 className="hf-legal-h2">1. Quem oferece o serviço</h2>
      <Controlador />

      <h2 className="hf-legal-h2">2. O que o Fiscerto faz</h2>
      <p>
        O Fiscerto é uma ferramenta de apoio ao trabalho contábil: importa notas fiscais
        eletrônicas, confere a classificação fiscal dos produtos (NCM, CFOP e tributação),
        aponta divergências e gera relatórios.
      </p>
      <p>
        <strong>O resultado é uma sugestão técnica, não um parecer fiscal.</strong> A decisão sobre
        o que declarar continua sendo do profissional responsável. Parte da análise usa modelos de
        inteligência artificial, que podem errar — por isso todo item auditado pode ser revisto,
        aprovado ou reprovado por você antes de virar relatório.
      </p>

      <h2 className="hf-legal-h2">3. Conta e responsabilidade</h2>
      <ul className="hf-lista-legal">
        <li>Você é responsável pela veracidade dos dados cadastrais e pelo sigilo da sua senha.</li>
        <li>
          Cada conta pode ter vários usuários. Quem administra a conta responde pelos acessos que
          concede.
        </li>
        <li>
          Você deve ter autorização das empresas cujos documentos fiscais processa na plataforma.
        </li>
      </ul>

      <h2 className="hf-legal-h2">4. Créditos, mensalidade e cobrança</h2>
      <ul className="hf-lista-legal">
        <li>
          O uso é pago por <strong>créditos</strong> e, quando contratada, por{' '}
          <strong>mensalidade</strong>. Os valores vigentes aparecem no sistema antes da
          contratação.
        </li>
        <li>
          A auditoria consome créditos por <strong>produto novo auditado</strong>, uma única vez
          por empresa. Sem saldo, a operação é bloqueada <strong>antes</strong> do envio — você é
          avisado do que falta em vez de descobrir depois.
        </li>
        <li>
          Créditos comprados não expiram enquanto a conta estiver ativa e{' '}
          <strong>não são conversíveis em dinheiro</strong>, salvo nas hipóteses de arrependimento
          e nos casos previstos no Código de Defesa do Consumidor.
        </li>
        <li>
          Créditos concedidos como bonificação (por exemplo, programa de indicação) são
          promocionais e não geram direito a reembolso.
        </li>
      </ul>

      <h2 className="hf-legal-h2">5. Certificado digital e senhas da SEFAZ</h2>
      <p>
        As credenciais usadas para baixar notas da SEFAZ ficam{' '}
        <strong>no seu computador</strong>, no aplicativo Desktop, e não são enviadas para os
        nossos servidores. A plataforma web registra apenas se elas existem, para saber se um
        download é possível. Guardar e proteger esses arquivos é responsabilidade sua.
      </p>

      <h2 className="hf-legal-h2">6. Uso aceitável</h2>
      <p>Você concorda em não:</p>
      <ul className="hf-lista-legal">
        <li>tentar acessar dados de outras contas ou contornar controles de segurança;</li>
        <li>automatizar acessos de forma a prejudicar a estabilidade do serviço;</li>
        <li>usar a plataforma para fins ilícitos ou para processar documentos de terceiros sem autorização.</li>
      </ul>
      <p>
        O descumprimento pode levar à suspensão da conta, com aviso sempre que isso não comprometer
        a apuração de um incidente.
      </p>

      <h2 className="hf-legal-h2">7. Disponibilidade</h2>
      <p>
        Trabalhamos para manter o serviço disponível, mas ele depende de terceiros (provedores de
        hospedagem, SEFAZ, meios de pagamento) e pode ter interrupções para manutenção. Não
        garantimos disponibilidade ininterrupta.
      </p>

      <h2 className="hf-legal-h2">8. Limitação de responsabilidade</h2>
      <p>
        O Fiscerto não responde por decisões fiscais tomadas com base nas sugestões da plataforma,
        nem por multas ou autuações decorrentes de informações que você declarou. Respondemos pelos
        danos diretos comprovadamente causados por falha nossa, nos limites da lei.
      </p>

      <h2 className="hf-legal-h2">9. Encerramento</h2>
      <p>
        Você pode encerrar a conta a qualquer momento pelo próprio sistema. Após o encerramento,
        mantemos os dados apenas pelos prazos legais descritos na{' '}
        <Link href="/legal/privacidade">Política de Privacidade</Link>.
      </p>

      <h2 className="hf-legal-h2">10. Alterações e foro</h2>
      <p>
        Mudanças relevantes nestes termos são publicadas aqui, com nova versão, e exigem novo
        aceite. Aplica-se a lei brasileira, no foro do domicílio do consumidor quando for o caso.
      </p>

      <p className="hf-legal-rodape">
        <Link href="/legal/privacidade">Política de Privacidade</Link>
      </p>
    </>
  )
}
