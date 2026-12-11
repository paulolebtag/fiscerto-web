"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { PendenciasWizard, type RespostaPendencias } from "@/components/companies/PendenciasWizard";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarImage,
} from "@/components/ui/avatar";
import { Icon, ICONS } from "@/components/ui/icon";
import { KPI } from "@/components/ui/kpi";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusConexao } from "@/components/ui/status-conexao";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Progress } from "@/components/ui/progress";
import { Tooltip } from "@/components/ui/tooltip";
import { Breadcrumbs } from "@/components/ui/breadcrumb";
import { Stepper } from "@/components/ui/stepper";
import { ToggleGroup } from "@/components/ui/toggle-group";
import { Dropzone } from "@/components/ui/dropzone";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { CheckboxField } from "@/components/ui/checkbox";
import { RadioFieldGroup } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import { MaskedInput } from "@/components/ui/masked-input";
import { Combobox } from "@/components/ui/combobox";
import { MultiSelect } from "@/components/ui/multi-select";
import { DatePicker } from "@/components/ui/date-picker";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { PageHeader, Section } from "@/components/ui/page-header";
import { Field } from "@/components/ui/field";
import { toast } from "sonner";
import { formatBRL } from "@/lib/masks";
import { cn } from "@/lib/utils";

/* --- Showcase helpers --- */
function Showcase({
  label,
  children,
  layout = "col",
}: {
  label: string;
  children: React.ReactNode;
  layout?: "col" | "row" | "grid";
}) {
  return (
    <div className="hf-showcase">
      <div className="hf-showcase-header">
        <div className="hf-showcase-label">{label}</div>
      </div>
      <div className={cn("hf-showcase-preview", layout)}>{children}</div>
    </div>
  );
}

/* --- Demo data --- */
type NF = {
  id: number;
  numero: string;
  emitente: string;
  cnpj: string;
  uf: string;
  valor: number;
  status: "authorized" | "pending" | "rejected" | "warning";
};

const NF_SAMPLES: NF[] = [
  { id: 1, numero: "000.012.345", emitente: "ACME Comércio LTDA", cnpj: "12.345.678/0001-00", uf: "SP", valor: 8420, status: "authorized" },
  { id: 2, numero: "000.012.346", emitente: "Beta Indústria S.A.", cnpj: "23.456.789/0001-10", uf: "RJ", valor: 142800.5, status: "authorized" },
  { id: 3, numero: "000.012.347", emitente: "Gama Tecnologia ME", cnpj: "34.567.890/0001-20", uf: "MG", valor: 3210.75, status: "pending" },
  { id: 4, numero: "000.012.348", emitente: "Delta Distribuidora", cnpj: "45.678.901/0001-30", uf: "SP", valor: 67250, status: "rejected" },
  { id: 5, numero: "000.012.349", emitente: "Épsilon Holdings", cnpj: "56.789.012/0001-40", uf: "RS", valor: 12480.3, status: "warning" },
];

const STATUS_MAP: Record<NF["status"], { variant: any; label: string }> = {
  authorized: { variant: "success", label: "Autorizada" },
  pending: { variant: "info", label: "Processando" },
  rejected: { variant: "danger", label: "Rejeitada" },
  warning: { variant: "warning", label: "Com aviso" },
};

/** Demonstração do wizard de pendências com dados fictícios: o "banco" é este estado local. */
const PENDENCIAS_DEMO: RespostaPendencias = {
  company_nome: "Mercado Exemplo",
  total: 6,
  abertas: 5,
  respondidas: 1,
  perguntas_empresa: [
    {
      ppg_id: "q1",
      chave: "estado_carne_bovina_suina",
      texto: "As carnes bovinas e suínas que vêm sem \"resfriado\" ou \"congelado\" no nome: como esta loja vende?",
      opcoes: [
        { chave: "resfriada", rotulo: "Resfriada (balcão do açougue)" },
        { chave: "congelada", rotulo: "Congelada" },
        { chave: "depende", rotulo: "Depende do produto (responder um a um)" },
      ],
      produtos: 3,
      respondida: false,
      resposta: null,
    },
  ],
  grupos: [
    {
      grupo: "opcoes:04061010|04061090",
      titulo: "Queijo muçarela: qual destes?",
      abertas: 3,
      opcoes: [
        { ncm: "04061010", rotulo: "0406.10.10 · Queijos frescos › Mozarela", itens: 3 },
        { ncm: "04061090", rotulo: "0406.10.90 · Queijos frescos › outros", itens: 3 },
      ],
      itens: [
        { ppd_id: "g1", nome: "QJ MUSSARELA TIROLEZ KG" },
        { ppd_id: "g2", nome: "QJ MUSSARELA FATIADA 150G" },
        { ppd_id: "g3", nome: "QJ MUSSARELA BUFALA BOLINHA 200G" },
      ],
    },
  ],
  pendencias: [
    { ppd_id: "g1", nome: "QJ MUSSARELA TIROLEZ KG", tipo: "ncm", grupo: null, pergunta: "O nome do produto não basta para decidir o NCM. Qual é o certo?", opcoes: [{ ncm: "04061010", rotulo: "0406.10.10 · Mozarela" }, { ncm: "04061090", rotulo: "0406.10.90 · outros" }, { ncm: null, rotulo: "outro NCM" }], motivo: null, pergunta_empresa: null, status: "aberta", resposta_ncm: null },
    { ppd_id: "g2", nome: "QJ MUSSARELA FATIADA 150G", tipo: "ncm", grupo: null, pergunta: "O nome do produto não basta para decidir o NCM. Qual é o certo?", opcoes: [{ ncm: "04061010", rotulo: "0406.10.10 · Mozarela" }, { ncm: "04061090", rotulo: "0406.10.90 · outros" }, { ncm: null, rotulo: "outro NCM" }], motivo: null, pergunta_empresa: null, status: "aberta", resposta_ncm: null },
    { ppd_id: "g3", nome: "QJ MUSSARELA BUFALA BOLINHA 200G", tipo: "ncm", grupo: null, pergunta: "O nome do produto não basta para decidir o NCM. Qual é o certo?", opcoes: [{ ncm: "04061010", rotulo: "0406.10.10 · Mozarela" }, { ncm: "04061090", rotulo: "0406.10.90 · outros" }, { ncm: null, rotulo: "outro NCM" }], motivo: null, pergunta_empresa: null, status: "aberta", resposta_ncm: null },
    { ppd_id: "p1", nome: "FURADEIRA DE IMPACTO BOSCH GSB 13 RE 650W", tipo: "ncm", grupo: null, pergunta: "O nome do produto não basta para decidir o NCM. Qual é o certo?", opcoes: [{ ncm: "84672100", rotulo: "8467.21.00 · Ferramentas com motor elétrico › Furadeiras" }, { ncm: "84672999", rotulo: "8467.29.99 · Ferramentas com motor elétrico › outras" }, { ncm: null, rotulo: "outro NCM" }], motivo: "A busca ficou entre duas classificações próximas.", pergunta_empresa: null, status: "aberta", resposta_ncm: null },
    { ppd_id: "p2", nome: "CARNE BOV ACEM 2A KG", tipo: "ncm", grupo: null, pergunta: "Resfriada ou congelada?", opcoes: [{ ncm: "02013000", rotulo: "0201.30.00 · Carne bovina desossada, fresca ou refrigerada" }, { ncm: "02023000", rotulo: "0202.30.00 · Carne bovina desossada, congelada" }], motivo: null, pergunta_empresa: "q1", status: "aberta", resposta_ncm: null },
    { ppd_id: "r1", nome: "TOALHA DE ROSTO KARSTEN 50X80", tipo: "ncm", grupo: null, pergunta: null, opcoes: [], motivo: null, pergunta_empresa: null, status: "respondida", resposta_ncm: "63026000" },
  ],
};

function PendenciasWizardDemo() {
  const [dados, setDados] = React.useState<RespostaPendencias>(PENDENCIAS_DEMO);
  const [atualizando, setAtualizando] = React.useState(false);
  const responder = async (corpo: Record<string, string>) => {
    setAtualizando(true);
    await new Promise((r) => setTimeout(r, 500));
    setDados((d) => {
      const fora = (corpo.excluir ?? "").split(",").filter(Boolean);
      const grupo = corpo.aplicar_grupo ? d.grupos?.find((g) => g.itens.some((i) => i.ppd_id === corpo.ppd_id)) : undefined;
      const fechados = new Set(
        corpo.ppg_id
          ? corpo.chave === "depende" ? [] : d.pendencias.filter((p) => p.pergunta_empresa === corpo.ppg_id).map((p) => p.ppd_id)
          : grupo ? grupo.itens.map((i) => i.ppd_id).filter((id) => !fora.includes(id)) : [corpo.ppd_id],
      );
      const pendencias = d.pendencias.map((p) =>
        fechados.has(p.ppd_id) ? { ...p, status: "respondida" as const, resposta_ncm: corpo.ncm ?? "resposta da loja" } : p,
      );
      const abertas = pendencias.filter((p) => p.status === "aberta").length;
      return {
        ...d,
        pendencias,
        perguntas_empresa: d.perguntas_empresa.map((q) => (q.ppg_id === corpo.ppg_id ? { ...q, respondida: true, resposta: corpo.chave } : q)),
        grupos: (d.grupos ?? [])
          .map((g) => ({ ...g, itens: g.itens.filter((i) => !fechados.has(i.ppd_id)) }))
          .map((g) => ({ ...g, abertas: g.itens.length }))
          .filter((g) => g.itens.length >= 2),
        abertas,
        respondidas: d.total - abertas,
      };
    });
    setAtualizando(false);
    return true;
  };
  return (
    <div className="flex flex-col gap-2">
      <PendenciasWizard dados={dados} atualizando={atualizando} onResponder={responder} onSair={() => toast.info("Aqui a tela voltaria para a lista")} />
      <Button variant="outline" size="sm" className="self-start" onClick={() => setDados(PENDENCIAS_DEMO)}>
        <Icon name="refresh" size={12} /> Recomeçar a demonstração
      </Button>
    </div>
  );
}

export default function DesignSystemPage() {
  const { theme, setTheme } = useTheme();
  const [tab, setTab] = React.useState("foundations");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [selected, setSelected] = React.useState<Set<string | number>>(new Set());
  const [combo, setCombo] = React.useState<string | null>(null);
  const [multi, setMulti] = React.useState<string[]>(["cfop-5102"]);
  const [date, setDate] = React.useState<Date | null>(null);
  const [slider, setSlider] = React.useState(12);
  const [density, setDensity] = React.useState<"compact" | "comfortable" | "spacious">("comfortable");

  const tabs = [
    { value: "foundations", label: "Foundations" },
    { value: "buttons", label: "Buttons" },
    { value: "forms", label: "Forms" },
    { value: "data", label: "Data" },
    { value: "feedback", label: "Feedback" },
    { value: "overlay", label: "Overlays" },
    { value: "patterns", label: "Patterns" },
    { value: "icons", label: "Ícones" },
  ];

  const tableColumns: DataTableColumn<NF>[] = [
    {
      key: "numero",
      header: "Número",
      cell: (r) => <span className="hf-tabular font-medium">{r.numero}</span>,
      sortValue: (r) => r.numero,
      width: 130,
    },
    {
      key: "emitente",
      header: "Emitente",
      cell: (r) => r.emitente,
      sortValue: (r) => r.emitente,
    },
    {
      key: "cnpj",
      header: "CNPJ",
      cell: (r) => <span className="hf-tabular text-[11.5px] text-[var(--text-tertiary)]">{r.cnpj}</span>,
      width: 160,
    },
    {
      key: "uf",
      header: "UF",
      cell: (r) => <Badge variant="neutral">{r.uf}</Badge>,
      width: 60,
    },
    {
      key: "valor",
      header: "Valor",
      cell: (r) => <span className="hf-tabular font-medium">{formatBRL(r.valor)}</span>,
      sortValue: (r) => r.valor,
      align: "right",
      width: 140,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <Badge variant={STATUS_MAP[r.status].variant}>
          <span className="hf-badge-dot" />
          {STATUS_MAP[r.status].label}
        </Badge>
      ),
      sortValue: (r) => r.status,
      width: 150,
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      {/* Top bar */}
      <div className="sticky top-0 z-50 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[color-mix(in_oklab,var(--bg-canvas)_92%,transparent)] px-7 py-2.5 backdrop-blur-[12px]">
        <div className="flex items-center gap-2 text-[12px] text-[var(--text-tertiary)]">
          <Icon name="layers" size={13} />
          <span>fiscerto.com</span>
          <Icon name="chevronRight" size={11} />
          <strong className="font-medium text-foreground">Design System</strong>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          <Icon name={theme === "dark" ? "sun" : "moon"} size={12} />
          {theme === "dark" ? "Light" : "Dark"}
        </Button>
      </div>

      <div className="mx-auto max-w-[1280px] px-10 pb-20 pt-7">
        <PageHeader
          eyebrow="Design System"
          title="fiscerto.com"
          description="Sistema de componentes corporativo para plataformas fiscais — densidade alta, tabular-nums por padrão, paleta semântica completa, light/dark. Source of truth visual do app."
        />

        <Tabs value={tab} onValueChange={setTab} className="mt-2">
          <TabsList variant="line" className="mb-6 w-full justify-start gap-2 overflow-x-auto">
            {tabs.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* FOUNDATIONS */}
          <TabsContent value="foundations">
            <Section
              title="Status da conexão com o Desktop"
              description="Aparece quando a tela depende de dados que vivem no computador do contador. A regra: nunca dizer 'não existe' quando a verdade é 'não consigo ver agora'."
            >
              <div className="flex flex-col gap-3">
                <StatusConexao estado={{ desktop_ok: false, desktop_motivo: "nenhum computador conectado" }} />
                <StatusConexao estado={{ desktop_ok: false, desktop_motivo: "app desatualizado" }} />
                <StatusConexao estado={{ desktop_ok: true, parcial: true, responderam: 1, consultados: 2 }} />
                <p className="text-xs text-[var(--text-tertiary)]">
                  Com tudo certo (desktop_ok e sem parcial) o componente não renderiza nada.
                </p>
              </div>
            </Section>

            <Section title="KPI Tiles" description="Para dashboards. Sempre tabular-nums.">
              <div className="hf-grid-4">
                <KPI label="NFs emitidas" value="1.284" icon={<Icon name="receipt" size={11} />} delta="+12%" deltaDirection="up" />
                <KPI label="Valor total" value="R$ 4.2M" icon={<Icon name="dollar" size={11} />} delta="-3,2%" deltaDirection="down" />
                <KPI label="Pendentes" value="42" icon={<Icon name="alertTriangle" size={11} />} subtle="últimas 24h" />
                <KPI label="Taxa autoriz." value="98,7%" icon={<Icon name="checkCircle" size={11} />} delta="+0,4pp" deltaDirection="up" />
              </div>
            </Section>

            <Section title="Cards" description="Container padrão — superfície compacta com header/content/footer opcionais.">
              <div className="hf-grid-3">
                <Card>
                  <CardHeader>
                    <CardTitle>Sem footer</CardTitle>
                    <CardDescription>Card minimalista.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-[12.5px] text-[var(--text-secondary)]">
                      Body com conteúdo simples.
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Com footer</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-[12.5px] text-[var(--text-secondary)]">
                      Conteúdo do card.
                    </p>
                  </CardContent>
                  <CardFooter>
                    <Button size="sm" variant="outline">Cancelar</Button>
                    <Button size="sm">Salvar</Button>
                  </CardFooter>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Stats inline</CardTitle>
                    <CardDescription>Combinando primitives</CardDescription>
                  </CardHeader>
                  <CardContent className="flex items-center gap-3">
                    <Avatar>
                      <AvatarFallback>PA</AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="text-[13px] font-medium">Paulo</div>
                      <div className="text-[11px] text-[var(--text-tertiary)]">Online agora</div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </Section>

            <Section title="Tipografia">
              <Card>
                <CardContent className="space-y-3">
                  <div className="text-[36px] font-semibold tracking-[-0.02em]">Display</div>
                  <div className="text-[28px] font-semibold tracking-[-0.02em]">H1 Title</div>
                  <div className="text-[18px] font-semibold">H2 Subtitle</div>
                  <div className="text-[14px]">Body base — 14px</div>
                  <div className="text-[13px]">Body compact — 13px (UI default)</div>
                  <div className="text-[12px] text-[var(--text-secondary)]">Caption — 12px</div>
                  <div className="hf-mono text-[11.5px] text-[var(--text-tertiary)]">JetBrains Mono · 11.5px</div>
                  <div className="hf-tabular text-[13px]">R$ 1.234.567,89 (tabular-nums)</div>
                </CardContent>
              </Card>
            </Section>
          </TabsContent>

          {/* BUTTONS */}
          <TabsContent value="buttons">
            <Section title="Variantes">
              <Showcase label="Variants" layout="row">
                <Button>Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="destructive">Destructive</Button>
                <Button variant="link">Link</Button>
              </Showcase>

              <Showcase label="Tamanhos" layout="row">
                <Button size="xs">xs</Button>
                <Button size="sm">sm</Button>
                <Button>default (md, 32px)</Button>
                <Button size="lg">lg</Button>
              </Showcase>

              <Showcase label="Com ícone" layout="row">
                <Button>
                  <Icon name="plus" size={12} />
                  Nova NF-e
                </Button>
                <Button variant="outline">
                  <Icon name="download" size={12} />
                  Exportar
                </Button>
                <Button variant="ghost">
                  Salvar
                  <Icon name="chevronRight" size={12} />
                </Button>
                <Button size="icon" variant="outline" aria-label="Settings">
                  <Icon name="settings" size={14} />
                </Button>
              </Showcase>

              <Showcase label="Loading / Disabled" layout="row">
                <Button disabled>
                  <Spinner size={12} />
                  Salvando…
                </Button>
                <Button variant="secondary" disabled>Disabled</Button>
              </Showcase>
            </Section>
          </TabsContent>

          {/* FORMS */}
          <TabsContent value="forms">
            <Section title="Inputs">
              <Showcase label="Input + Field" layout="grid">
                <div className="hf-grid-2">
                  <Field label="Razão social" required>
                    <Input placeholder="Nome da empresa" />
                  </Field>
                  <Field label="CNPJ" required hint="Informe sem formatação">
                    <MaskedInput mask="cnpj" placeholder="00.000.000/0000-00" />
                  </Field>
                  <Field label="CPF do responsável">
                    <MaskedInput mask="cpf" placeholder="000.000.000-00" />
                  </Field>
                  <Field label="Valor total">
                    <MaskedInput mask="currency" placeholder="0,00" />
                  </Field>
                  <Field label="Data de emissão">
                    <DatePicker value={date} onChange={setDate} />
                  </Field>
                  <Field label="Telefone">
                    <MaskedInput mask="phone" placeholder="(11) 99999-9999" />
                  </Field>
                </div>
              </Showcase>

              <Showcase label="Estados">
                <div className="hf-grid-3">
                  <Field label="CNPJ" error="CNPJ inválido — verifique os dígitos.">
                    <MaskedInput mask="cnpj" defaultValue="11222333000100" aria-invalid />
                  </Field>
                  <Field label="Email" success="Endereço verificado.">
                    <Input type="email" defaultValue="ok@empresa.com" />
                  </Field>
                  <Field label="Senha" hint="Mínimo 8 caracteres">
                    <Input type="password" defaultValue="••••••••" />
                  </Field>
                </div>
              </Showcase>

              <Showcase label="Textarea">
                <Field label="Observações" hint="Máximo 500 caracteres">
                  <Textarea rows={4} placeholder="Detalhes da operação..." />
                </Field>
              </Showcase>
            </Section>

            <Section title="Select & Combobox">
              <Showcase label="Select (shadcn)" layout="row">
                <div className="w-64">
                  <Select>
                    <SelectTrigger>
                      <SelectValue placeholder="UF emitente" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sp">São Paulo</SelectItem>
                      <SelectItem value="rj">Rio de Janeiro</SelectItem>
                      <SelectItem value="mg">Minas Gerais</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </Showcase>

              <Showcase label="Combobox (com busca)">
                <div className="w-96">
                  <Combobox
                    value={combo}
                    onValueChange={setCombo}
                    options={[
                      { value: "acme", label: "ACME Comércio LTDA" },
                      { value: "beta", label: "Beta Indústria S.A." },
                      { value: "gama", label: "Gama Tecnologia ME" },
                      { value: "delta", label: "Delta Distribuidora EIRELI" },
                      { value: "epsilon", label: "Épsilon Holdings S.A." },
                    ]}
                    placeholder="Buscar empresa por nome..."
                    iconLeft={<Icon name="building" size={13} />}
                  />
                </div>
              </Showcase>

              <Showcase label="MultiSelect">
                <div className="w-96">
                  <MultiSelect
                    values={multi}
                    onValuesChange={setMulti}
                    options={[
                      { value: "cfop-5102", label: "CFOP 5102" },
                      { value: "cfop-6102", label: "CFOP 6102" },
                      { value: "icms-st", label: "ICMS-ST" },
                      { value: "pis-cofins", label: "PIS/COFINS" },
                      { value: "iss", label: "ISS" },
                      { value: "difal", label: "DIFAL" },
                    ]}
                    placeholder="Selecione tags fiscais..."
                  />
                </div>
              </Showcase>
            </Section>

            <Section title="Checkbox / Radio / Switch / Slider">
              <Showcase label="Controles">
                <div className="space-y-3">
                  <CheckboxField label="Optar pelo Simples Nacional" hint="Receita até R$ 4.8M/ano" defaultChecked />
                  <CheckboxField label="Incluir notas canceladas" />
                </div>
              </Showcase>

              <Showcase label="Radio">
                <RadioFieldGroup
                  defaultValue="presumido"
                  options={[
                    { value: "simples", label: "Simples Nacional", hint: "Receita até R$ 4.8M/ano" },
                    { value: "presumido", label: "Lucro Presumido" },
                    { value: "real", label: "Lucro Real", hint: "Receita acima de R$ 78M/ano" },
                  ]}
                />
              </Showcase>

              <Showcase label="Switch" layout="row">
                <div className="flex items-center gap-2">
                  <Switch id="notif" defaultChecked />
                  <Label htmlFor="notif">Notificar por email</Label>
                </div>
              </Showcase>

              <Showcase label="Slider">
                <Field label={`Alíquota ICMS · ${slider.toFixed(1)}%`}>
                  <Slider value={slider} onChange={setSlider} min={0} max={20} step={0.5} showValue formatValue={(v) => v.toFixed(1) + "%"} />
                </Field>
              </Showcase>
            </Section>

            <Section title="File upload (dropzone)">
              <Dropzone
                accept=".xml,.pdf"
                onFiles={(files) => toast.success(`${files.length} arquivo(s) recebido(s)`)}
                title="Arraste arquivos XML ou PDF aqui"
                cta="selecione no computador"
                hint=".xml, .pdf · Até 10MB cada · Múltiplos arquivos"
              />
            </Section>
          </TabsContent>

          {/* DATA */}
          <TabsContent value="data">
            <Section
              title="DataTable"
              description="Sort, paginação, seleção múltipla, sticky columns, densidade alternável, empty/loading states."
            >
              <div className="mb-3 flex items-center justify-between">
                <ToggleGroup
                  value={density}
                  onValueChange={(v) => setDensity(v as any)}
                  options={[
                    { value: "compact", label: "Compact" },
                    { value: "comfortable", label: "Comfort" },
                    { value: "spacious", label: "Spacious" },
                  ]}
                />
                {selected.size > 0 && (
                  <div className="flex items-center gap-2 text-[12px]">
                    <strong>{selected.size}</strong> selecionadas
                    <Button size="xs" variant="outline" onClick={() => setSelected(new Set())}>
                      Limpar
                    </Button>
                  </div>
                )}
              </div>
              <DataTable
                data={NF_SAMPLES}
                columns={tableColumns}
                rowKey={(r) => r.id}
                pageSize={5}
                density={density}
                selection={{ selected, onChange: setSelected }}
                toolbarLeft={
                  <Input placeholder="Buscar nota..." className="h-7 max-w-72 text-[12px]" />
                }
                toolbarRight={
                  <>
                    <Button size="sm" variant="outline">
                      <Icon name="filter" size={12} />
                      Filtros
                    </Button>
                    <Button size="sm">
                      <Icon name="plus" size={12} />
                      Nova NF
                    </Button>
                  </>
                }
              />
            </Section>

            <Section title="Estados de tabela">
              <div className="hf-grid-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Loading</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {[1, 2, 3, 4].map((i) => (
                        <Skeleton key={i} height={28} />
                      ))}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Empty state</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <EmptyState
                      icon={<Icon name="inbox" size={20} />}
                      title="Nenhuma NF-e"
                      description="Comece emitindo sua primeira nota."
                      action={
                        <Button size="sm">
                          <Icon name="plus" size={11} />
                          Emitir
                        </Button>
                      }
                    />
                  </CardContent>
                </Card>
              </div>
            </Section>
          </TabsContent>

          {/* FEEDBACK */}
          <TabsContent value="feedback">
            <Section title="Badges semânticas">
              <Showcase label="Soft tones" layout="row">
                <Badge variant="neutral">Neutral</Badge>
                <Badge variant="primary">Primary</Badge>
                <Badge variant="success"><span className="hf-badge-dot" />Autorizada</Badge>
                <Badge variant="warning">Aviso</Badge>
                <Badge variant="danger">Rejeitada</Badge>
                <Badge variant="info">Processando</Badge>
              </Showcase>
              <Showcase label="Solid (use com parcimônia)" layout="row">
                <Badge>Default</Badge>
                <Badge variant="solid-success">Sucesso</Badge>
                <Badge variant="solid-warning">Aviso</Badge>
                <Badge variant="solid-danger">Erro</Badge>
              </Showcase>
            </Section>

            <Section title="Chips (interativos)">
              <Showcase label="Filter chips" layout="row">
                <Chip variant="filter" onRemove={() => toast("Removido")}>UF: SP</Chip>
                <Chip variant="filter" onRemove={() => toast("Removido")}>Status: Autorizada</Chip>
                <Chip onRemove={() => toast("Removido")}>Tag genérica</Chip>
              </Showcase>
            </Section>

            <Section title="Avatares">
              <Showcase label="Sizes" layout="row">
                <Avatar size="sm"><AvatarFallback>PA</AvatarFallback></Avatar>
                <Avatar><AvatarFallback>PA</AvatarFallback></Avatar>
                <Avatar size="lg"><AvatarFallback>PA</AvatarFallback></Avatar>
                <AvatarGroup>
                  <Avatar><AvatarFallback>JS</AvatarFallback></Avatar>
                  <Avatar><AvatarFallback>MA</AvatarFallback></Avatar>
                  <Avatar><AvatarFallback>+3</AvatarFallback></Avatar>
                </AvatarGroup>
              </Showcase>
            </Section>

            <Section title="Tooltips, Progress, Skeleton">
              <Showcase label="Tooltip + Progress" layout="row">
                <Tooltip content="Visualizar nota">
                  <Button size="icon" variant="ghost" aria-label="Ver">
                    <Icon name="eye" size={14} />
                  </Button>
                </Tooltip>
                <div className="w-48">
                  <Progress value={62} />
                </div>
                <div className="w-48">
                  <Progress indeterminate />
                </div>
              </Showcase>
              <Showcase label="Skeleton" layout="col">
                <Skeleton width={240} />
                <Skeleton width={180} height={10} />
                <Skeleton width="50%" height={28} />
              </Showcase>
            </Section>

            <Section title="Toasts (Sonner)">
              <Showcase label="Triggers" layout="row">
                <Button size="sm" variant="outline" onClick={() => toast.success("NF-e autorizada")}>Success</Button>
                <Button size="sm" variant="outline" onClick={() => toast.info("Processando…")}>Info</Button>
                <Button size="sm" variant="outline" onClick={() => toast.warning("Verifique campos")}>Warning</Button>
                <Button size="sm" variant="outline" onClick={() => toast.error("CNPJ inválido")}>Error</Button>
              </Showcase>
            </Section>
          </TabsContent>

          {/* OVERLAY */}
          <TabsContent value="overlay">
            <Section title="Dialog">
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button>Abrir Dialog</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Confirmar emissão</DialogTitle>
                    <DialogDescription>
                      Esta ação enviará a NF-e para a SEFAZ. Não é reversível.
                    </DialogDescription>
                  </DialogHeader>
                  <p className="text-[12.5px] text-[var(--text-secondary)]">
                    Total: <strong className="hf-tabular">R$ 142.800,50</strong>
                  </p>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
                    <Button onClick={() => { toast.success("NF-e enviada"); setDialogOpen(false); }}>
                      Confirmar
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </Section>

            <Section title="Accordion">
              <Accordion type="single" collapsible className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface)]">
                <AccordionItem value="a">
                  <AccordionTrigger>Tributos incluídos</AccordionTrigger>
                  <AccordionContent>
                    ICMS, PIS, COFINS e ISS são calculados automaticamente conforme regime tributário e CFOP.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="b">
                  <AccordionTrigger>Notas canceladas</AccordionTrigger>
                  <AccordionContent>
                    Notas canceladas permanecem no histórico para fins de auditoria.
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </Section>
          </TabsContent>

          {/* PATTERNS */}
          <TabsContent value="patterns">
            <Section
              title="Pendências uma a uma (wizard)"
              description="Uma decisão por vez em tela cheia: escolhe, confirma, vem a próxima. Dados de exemplo — aqui nada é gravado."
            >
              <PendenciasWizardDemo />
            </Section>

            <Section title="Breadcrumbs + Stepper">
              <Showcase label="Navegação">
                <Breadcrumbs
                  items={[
                    { label: "Dashboard", href: "#" },
                    { label: "Notas Fiscais", href: "#" },
                    { label: "Nova NF-e" },
                  ]}
                />
                <Separator />
                <Stepper
                  current={2}
                  steps={[
                    { label: "Emitente" },
                    { label: "Destinatário" },
                    { label: "Itens" },
                    { label: "Tributos" },
                    { label: "Confirmação" },
                  ]}
                />
              </Showcase>
            </Section>

            <Section title="Form layout (grid 2 colunas)">
              <Card>
                <CardContent>
                  <div className="hf-grid-2">
                    <Field label="Razão social" required>
                      <Input placeholder="Empresa LTDA" />
                    </Field>
                    <Field label="CNPJ" required>
                      <MaskedInput mask="cnpj" />
                    </Field>
                    <Field label="Email">
                      <Input type="email" placeholder="contato@empresa.com.br" />
                    </Field>
                    <Field label="Telefone">
                      <MaskedInput mask="phone" />
                    </Field>
                  </div>
                </CardContent>
                <CardFooter>
                  <Button variant="outline">Cancelar</Button>
                  <Button>Salvar empresa</Button>
                </CardFooter>
              </Card>
            </Section>
          </TabsContent>

          {/* ICONS */}
          <TabsContent value="icons">
            <Section title={`Biblioteca de ícones · ${Object.keys(ICONS).length} glifos`}>
              <Card>
                <CardContent>
                  <div className="grid grid-cols-6 gap-3 md:grid-cols-8 lg:grid-cols-10">
                    {Object.keys(ICONS).map((name) => (
                      <div
                        key={name}
                        className="flex flex-col items-center justify-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                      >
                        <Icon name={name} size={18} />
                        <span className="hf-mono truncate text-[10px] text-[var(--text-tertiary)]" title={name}>
                          {name}
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </Section>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
