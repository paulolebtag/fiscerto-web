"use client";

import * as React from "react";
import Link from "next/link";
import { PageHeader, Section } from "@/components/ui/page-header";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

// Deep-link para abrir o app Desktop instalado (protocolo custom).
// ⚠️ Contrato Web↔Desktop — o esquema exato deve ser alinhado no UPGRADE-COMPARTILHADO.md §7.
// ⚠️ O app Desktop precisa REGISTRAR o esquema fiscerto:// (UriSchemeRegistrar) para isto abrir.
// O Desktop registra AMBOS fiscerto:// (novo) e hubfiscal:// (compatibilidade), então o link abre
// tanto em instalações novas quanto antigas.
const DESKTOP_PROTOCOL = "fiscerto://certificados";
// Instalador do Desktop no feed público (Velopack/MinIO). ~56 MB.
// Nome do arquivo = PackId do Velopack, que passou a ser "FiscertoDesktop" no rebrand (quebra limpa
// feita enquanto só havia instalações de teste). O release_desktop.ps1 gera este Setup nativamente.
const DESKTOP_INSTALLER_URL =
  "https://downloads.example.com/desktop-releases/win/FiscertoDesktop-win-Setup.exe";
const DESKTOP_INSTALLER_SIZE = "~56 MB";

const STEPS: { title: string; description: string; icon: string }[] = [
  {
    icon: "download",
    title: "Baixe e instale o app Desktop",
    description:
      "O aplicativo roda no computador do escritório e é onde ficam guardados, com segurança, o certificado e as credenciais fiscais.",
  },
  {
    icon: "user",
    title: "Faça login com a mesma conta",
    description:
      "Use o mesmo e-mail e senha da plataforma web. O app reconhece automaticamente as empresas do seu escritório.",
  },
  {
    icon: "building",
    title: "Selecione a empresa",
    description:
      "Escolha a empresa que vai receber o certificado. Cada empresa tem suas próprias credenciais.",
  },
  {
    icon: "shield",
    title: "Envie o certificado no Desktop",
    description:
      "Adicione o arquivo .pfx (A1) e a senha diretamente no app Desktop. Esses dados nunca saem do seu computador.",
  },
  {
    icon: "checkCircle",
    title: "Pronto — o status aparece aqui",
    description:
      "A plataforma web passa a mostrar se a empresa tem certificado válido, sem nunca receber o arquivo ou a senha.",
  },
];

export default function CertificadosPage() {
  const [ajudaOpen, setAjudaOpen] = React.useState(false);

  // Tenta abrir o app pelo protocolo. Se nada assumir o foco em ~1,5s (app não instalado ou
  // esquema não registrado), abre o modal explicativo com o download. Se o SO abrir o app, a
  // janela perde o foco (blur) e o modal é cancelado.
  const abrirDesktop = React.useCallback(() => {
    let caiuNoFallback = true;
    const aoSair = () => {
      caiuNoFallback = false;
      window.removeEventListener("blur", aoSair);
    };
    window.addEventListener("blur", aoSair);
    window.setTimeout(() => {
      window.removeEventListener("blur", aoSair);
      if (caiuNoFallback && !document.hidden) setAjudaOpen(true);
    }, 1500);
    window.location.href = DESKTOP_PROTOCOL;
  }, []);

  return (
    <>
      <PageHeader
        eyebrow="Empresas"
        title="Certificados digitais"
        description="Onde e como configurar o certificado digital das suas empresas para baixar notas e auditar."
        actions={
          <div className="flex items-center gap-2">
            <Button onClick={abrirDesktop}>
              <Icon name="external" size={13} /> Abrir app Desktop
            </Button>
            <Button asChild variant="outline">
              <a href={DESKTOP_INSTALLER_URL} download>
                <Icon name="download" size={13} /> Baixar instalador
              </a>
            </Button>
          </div>
        }
      />

      {/* Por que o certificado não fica na web */}
      <Card className="mb-6 border-[var(--border-default)] bg-[var(--bg-subtle)]">
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--success-100)] text-[var(--success-700)]">
              <Icon name="lock" size={16} />
            </div>
            <div>
              <CardTitle className="text-[14px]">
                Seu certificado fica só no seu computador
              </CardTitle>
              <CardDescription className="mt-1 leading-relaxed">
                Por segurança, o arquivo do certificado (.pfx), a senha e o acesso à SEFAZ
                vivem exclusivamente no <strong>app Desktop</strong>, instalado na máquina
                do escritório. A plataforma web <strong>nunca</strong> recebe nem armazena
                esses dados — ela apenas exibe o <em>status</em> (se há certificado e se
                está válido). Por isso não existe envio de certificado aqui pelo navegador.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Passo a passo */}
      <Section
        title="Como adicionar um certificado"
        description="O processo é feito no app Desktop. Em poucos passos:"
        className="mb-6"
      >
        <ol className="flex flex-col gap-3">
          {STEPS.map((step, i) => (
            <li key={step.title}>
              <Card>
                <CardContent className="flex items-start gap-3.5 py-3.5">
                  <div className="flex flex-col items-center gap-1.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--surface-primary)] text-[11px] font-semibold text-[var(--on-primary)] hf-tabular">
                      {i + 1}
                    </span>
                    {i < STEPS.length - 1 && (
                      <span className="h-full min-h-4 w-px flex-1 bg-[var(--border-subtle)]" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Icon
                        name={step.icon}
                        size={14}
                        className="text-[var(--text-tertiary)]"
                      />
                      <span className="text-[13px] font-semibold text-foreground">
                        {step.title}
                      </span>
                    </div>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                      {step.description}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      </Section>

      {/* Ver status por empresa */}
      <Card className="mb-6">
        <CardContent className="flex flex-col items-start gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--info-100)] text-[var(--info-700)]">
              <Icon name="building" size={16} />
            </div>
            <div>
              <p className="text-[13px] font-semibold text-foreground">
                Ver o status por empresa
              </p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                A situação do certificado de cada empresa aparece na tela de Empresas.
              </p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/companies">
              Ir para Empresas <Icon name="arrowRight" size={13} />
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* FAQ */}
      <Section title="Dúvidas frequentes">
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="q1">
            <AccordionTrigger>Preciso mesmo instalar o app Desktop?</AccordionTrigger>
            <AccordionContent>
              Sim. O certificado digital e a comunicação com a SEFAZ acontecem no computador
              do escritório, pelo app Desktop. É o que mantém suas credenciais fiscais fora
              da nuvem. A plataforma web serve para auditar, gerar relatórios e acompanhar o
              status.
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="q2">
            <AccordionTrigger>
              A plataforma web guarda meu certificado ou minha senha?
            </AccordionTrigger>
            <AccordionContent>
              Não. A web recebe apenas o status reportado pelo Desktop (tem certificado /
              está válido / vence em tal data). O arquivo .pfx e a senha permanecem apenas no
              seu computador.
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="q3">
            <AccordionTrigger>Que tipo de certificado é aceito?</AccordionTrigger>
            <AccordionContent>
              Certificado <strong>A1</strong> (arquivo .pfx com senha), configurado por
              empresa dentro do app Desktop.
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </Section>

      {/* Fallback quando o app Desktop não abre (não instalado ou esquema não registrado) */}
      <Dialog open={ajudaOpen} onOpenChange={setAjudaOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Não encontramos o app Desktop</DialogTitle>
            <DialogDescription>
              O app Desktop é onde ficam, com segurança, o certificado (.pfx) e as credenciais da
              SEFAZ — eles nunca sobem para a web. Instale-o para configurar o certificado e baixar
              notas.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            <p className="flex items-center gap-2 font-medium text-foreground">
              <Icon name="download" size={14} /> Instalador para Windows · {DESKTOP_INSTALLER_SIZE}
            </p>
            <p className="mt-1">
              Depois de instalar, faça login com a mesma conta e volte aqui — o botão “Abrir app
              Desktop” passará a abrir o aplicativo direto.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAjudaOpen(false)}>
              Fechar
            </Button>
            <Button asChild>
              <a href={DESKTOP_INSTALLER_URL} download onClick={() => setAjudaOpen(false)}>
                <Icon name="download" size={13} /> Baixar instalador
              </a>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
