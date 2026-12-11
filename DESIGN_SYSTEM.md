# Hubfiscal Design System

Sistema visual oficial do `hubfiscal-app/`. Source of truth: este documento + os arquivos referenciados.

**Live preview:** rode `npm run dev` e acesse [`http://localhost:3000/design-system`](http://localhost:3000/design-system).

---

## Princípios

1. **Densidade alta** — controles de 32px (h-8), tabelas de 30-36px. UIs fiscais mostram muito por tela.
2. **Coral fica no logo** — UI usa azul profundo (`oklch(0.50 0.16 252)` = `--primary-600`). Coral só em marketing/logo.
3. **Tokens semânticos** — componentes consomem `--bg-surface`, `--text-primary`, `--primary-600`. Light/dark sai automático.
4. **Tabular-nums por padrão** em valores fiscais (use a utility `hf-tabular`).
5. **Paleta semântica completa**: primary (azul), success (verde), warning (amber), danger (vermelho), info (azul claro).

---

## Estrutura de arquivos

```
hubfiscal-app/
├── app/
│   ├── globals.css                  # Importa tokens + components, remapeia shadcn → DS
│   ├── layout.tsx                   # Inter + JetBrains Mono + ThemeProvider
│   ├── styles/
│   │   ├── tokens.css               # Cores, type, spacing, radius, shadow
│   │   └── components.css           # Classes .hf-* (table, KPI, dropzone, stepper…)
│   └── design-system/
│       └── page.tsx                 # Live showcase
├── components/ui/                   # Componentes (shadcn + DS)
└── lib/
    ├── masks.ts                     # Máscaras BR + formatBRL/parseBRL
    └── utils.ts                     # cn() helper
```

---

## Tokens

Tudo em `app/styles/tokens.css`. Exemplos de uso (Tailwind v4):

```tsx
<div className="bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-default)]">
  <h2 className="text-[18px] font-semibold tracking-[-0.01em]">Título</h2>
  <p className="text-[var(--text-secondary)] text-[13px]">Subtítulo</p>
</div>
```

### Famílias de cor (OKLCH)

| Família | Tokens | Uso |
|---|---|---|
| **Brand coral** | `--brand-coral-50..600` | **Reservado para logo/marketing**. Não usar em UI. |
| **Neutral** | `--neutral-0, 25, 50, 75, 100, 150, 200, 300, 400, 500, 600, 700, 800, 850, 900, 950, 1000` | Backgrounds, bordas, textos. |
| **Primary** | `--primary-50..950` (base = `--primary-600`) | Botões primários, links, foco. |
| **Success** | `--success-50..900` | Estados positivos (NF autorizada). |
| **Warning** | `--warning-50..900` | Avisos. |
| **Danger** | `--danger-50..900` | Erros, ações destrutivas, NF rejeitada. |
| **Info** | `--info-50..900` | Notificações, em processamento. |

### Roles semânticos (use estes!)

| Categoria | Tokens |
|---|---|
| Backgrounds | `--bg-canvas` (app shell), `--bg-surface` (cards), `--bg-subtle` (alt rows), `--bg-muted` (disabled), `--bg-emphasis`, `--bg-inverse` |
| Text | `--text-primary`, `--text-secondary`, `--text-tertiary`, `--text-disabled`, `--text-inverse`, `--text-link`, `--text-link-hover` |
| Borders | `--border-subtle`, `--border-default`, `--border-strong`, `--border-inverse`, `--border-focus` |
| Action primary | `--action-primary-bg`, `-hover`, `-active`, `-fg` |
| Action secondary | `--action-secondary-bg`, `-hover`, `-active`, `-fg`, `-border` |
| Action ghost | `--action-ghost-bg-hover`, `-active`, `-fg` |
| Action danger | `--action-danger-bg`, `-hover`, `-active`, `-fg` |
| Status surfaces | `--surface-{success,warning,danger,info,primary}` + `--on-{success,warning,danger,info,primary}` |
| Shadows | `--shadow-xs, -sm, -md, -lg, -xl, -focus, -focus-danger` |
| Radius | `--radius-{none, xs, sm, md, lg, xl, 2xl, full}` (4-16px) |
| Spacing | `--space-{0..20}` (escala 4px) |
| Type | `--font-sans-hf`, `--font-mono-hf`, `--text-{2xs..5xl}`, `--leading-*`, `--tracking-*` |
| Z-index | `--z-{base, dropdown, sticky, overlay, modal, toast, tooltip}` |
| Motion | `--ease-{out, in-out}`, `--dur-{fast, base, slow}` |
| Heights | `--row-height-*`, `--control-height-{xs, sm, md, lg}` |

### Remapeamento Shadcn → DS

Os tokens semânticos do shadcn foram remapeados em `app/globals.css`:

| Shadcn | DS |
|---|---|
| `--background` | `--bg-canvas` |
| `--foreground` | `--text-primary` |
| `--card` | `--bg-surface` |
| `--popover` | `--bg-surface` |
| `--primary` | `--primary-600` (light) / `--primary-500` (dark) |
| `--secondary` | `--bg-subtle` |
| `--muted` | `--bg-muted` |
| `--accent` | `--bg-subtle` |
| `--destructive` | `--danger-600/500` |
| `--border` | `--border-default` |
| `--ring` | `--primary-500/400` |

Isso significa: **todos os componentes shadcn em `components/ui/*` ficam visualmente alinhados ao DS sem precisar reescrevê-los**. Apenas a **densidade** (alturas) foi ajustada para casar com os 32px do DS.

---

## Componentes

### Shadcn refinados (mesma API original)

| Componente | Arquivo | Uso |
|---|---|---|
| `Button` | `components/ui/button.tsx` | Variants: default, secondary, outline, ghost, destructive, link. Sizes: xs (22px), sm (28px), default (32px), lg (40px), icon. |
| `Input` | `components/ui/input.tsx` | h-8 padrão. Para máscaras BR use `MaskedInput`. |
| `Textarea` | `components/ui/textarea.tsx` | min 72px. |
| `Label` | `components/ui/label.tsx` | Use dentro de `Field`. |
| `Select` (+ SelectTrigger/Content/Item/Value) | `components/ui/select.tsx` | Listas curtas. |
| `Card` (+ CardHeader/Title/Description/Content/Footer/Action) | `components/ui/card.tsx` | Container padrão. |
| `Dialog` (+ DialogTrigger/Content/Header/Title/Description/Footer) | `components/ui/dialog.tsx` | Modal. |
| `AlertDialog` (+ Action/Cancel) | `components/ui/alert-dialog.tsx` | Confirmação destrutiva. |
| `DropdownMenu` | `components/ui/dropdown-menu.tsx` | Menus contextuais. |
| `Tabs` (+ TabsList/Trigger/Content) | `components/ui/tabs.tsx` | Variants: default, line. |
| `Switch` | `components/ui/switch.tsx` | Toggle. |
| `Avatar` (+ Image/Fallback/Group/Badge) | `components/ui/avatar.tsx` | |
| `Badge` | `components/ui/badge.tsx` | Variants semânticos: neutral, primary, success, warning, danger, info, solid-*. |
| `Separator` | `components/ui/separator.tsx` | |
| `Form` (rhf+zod) | `components/ui/form.tsx` | |
| `Toaster` | `components/ui/sonner.tsx` | Usa `import { toast } from 'sonner'`. |

### Novos do DS

| Componente | Arquivo | Uso |
|---|---|---|
| `Icon` (+ `ICONS`) | `components/ui/icon.tsx` | 80+ ícones SVG inline. `<Icon name="search" size={14} />`. |
| `MaskedInput` | `components/ui/masked-input.tsx` | `<MaskedInput mask="cnpj | cpf | currency | date | phone | cep | ie" />`. |
| `Field` | `components/ui/field.tsx` | Wrapper de form: label + controle + hint/error/success. **Use sempre**. |
| `KPI` | `components/ui/kpi.tsx` | Tile de dashboard. Tabular-nums automático. |
| `Chip` | `components/ui/chip.tsx` | Badge interativo (filter, removível). |
| `EmptyState` | `components/ui/empty-state.tsx` | Lista vazia. |
| `Skeleton` | `components/ui/skeleton.tsx` | Loading shimmer. |
| `Spinner` | `components/ui/spinner.tsx` | Spinner inline. |
| `Progress` | `components/ui/progress.tsx` | Linear, tones: primary/success/warning/danger, ou indeterminate. |
| `Tooltip` (+ Provider/Root/Trigger/Content) | `components/ui/tooltip.tsx` | Wrapper Radix. |
| `Accordion` (+ Item/Trigger/Content) | `components/ui/accordion.tsx` | Colapsável. |
| `Checkbox` + `CheckboxField` | `components/ui/checkbox.tsx` | Radix Checkbox. `CheckboxField` traz label+hint. |
| `RadioGroup` + `RadioGroupItem` + `RadioFieldGroup` | `components/ui/radio-group.tsx` | `RadioFieldGroup` recebe array de options. |
| `Breadcrumbs` | `components/ui/breadcrumb.tsx` | Trilha de navegação. |
| `Stepper` | `components/ui/stepper.tsx` | Wizard. |
| `Sheet` (+ Content/Header/Footer/Title/Description/Body) | `components/ui/sheet.tsx` | Drawer lateral. |
| `Dropzone` | `components/ui/dropzone.tsx` | Drag&drop arquivos. |
| `ToggleGroup<T>` | `components/ui/toggle-group.tsx` | Segmented control. |
| `PageHeader` + `Section` | `components/ui/page-header.tsx` | Header padrão de páginas + wrappers de seção. |
| `Slider` | `components/ui/slider.tsx` | Input range estilizado. |
| `Combobox<T>` | `components/ui/combobox.tsx` | Select com busca. |
| `MultiSelect<T>` | `components/ui/multi-select.tsx` | Multi-seleção com chips. |
| `DatePicker` + `CalendarGrid` | `components/ui/date-picker.tsx` | DatePicker com input mascarado + popover. |
| `DataTable<T>` | `components/ui/data-table.tsx` | Tabela TS: sort, paginação, seleção, sticky cols, densidade, empty/loading. |
| `ThemeProvider` | `components/ui/theme-provider.tsx` | next-themes (já no `app/layout.tsx`). |

---

## Padrões obrigatórios

### Form

```tsx
'use client'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MaskedInput } from '@/components/ui/masked-input'
import { Button } from '@/components/ui/button'

const schema = z.object({
  razaoSocial: z.string().min(1, 'Obrigatório'),
  cnpj: z.string().regex(/^\d{14}$/, 'CNPJ inválido'),
})

const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } =
  useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) })

return (
  <form onSubmit={handleSubmit(onSubmit)}>
    <div className="hf-grid-2">
      <Field label="Razão social" required error={errors.razaoSocial?.message}>
        <Input {...register('razaoSocial')} aria-invalid={!!errors.razaoSocial} />
      </Field>
      <Field label="CNPJ" required error={errors.cnpj?.message}>
        <MaskedInput
          mask="cnpj"
          onValueChange={({ raw }) => setValue('cnpj', raw, { shouldValidate: true })}
          aria-invalid={!!errors.cnpj}
        />
      </Field>
    </div>
    <Button type="submit" disabled={isSubmitting}>Salvar</Button>
  </form>
)
```

### Tabela

```tsx
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { Badge } from '@/components/ui/badge'
import { formatBRL } from '@/lib/masks'

const cols: DataTableColumn<Cliente>[] = [
  { key: 'razao_social', header: 'Razão social', cell: (r) => r.razao_social, sortValue: (r) => r.razao_social },
  { key: 'cnpj', header: 'CNPJ', cell: (r) => <span className="hf-tabular">{r.cnpj}</span>, width: 160 },
  { key: 'saldo', header: 'Saldo', cell: (r) => <span className="hf-tabular">{formatBRL(r.saldo)}</span>, sortValue: (r) => r.saldo, align: 'right', width: 140 },
  { key: 'status', header: 'Status', cell: (r) => <Badge variant={r.status === 'ativo' ? 'success' : 'neutral'}>{r.status}</Badge>, width: 100 },
]

<DataTable
  data={clientes}
  columns={cols}
  rowKey={(r) => r.cliente_id}
  loading={loading}
  pageSize={20}
  density="comfortable"
/>
```

### Dashboard com KPIs

```tsx
<div className="hf-grid-4">
  <KPI label="NFs emitidas" value="1.284" icon={<Icon name="receipt" size={11} />} delta="+12%" deltaDirection="up" />
  <KPI label="Valor total" value={formatBRL(4_200_000)} icon={<Icon name="dollar" size={11} />} delta="-3,2%" deltaDirection="down" />
  <KPI label="Pendentes" value="42" icon={<Icon name="alertTriangle" size={11} />} subtle="últimas 24h" />
  <KPI label="Taxa autoriz." value="98,7%" icon={<Icon name="checkCircle" size={11} />} delta="+0,4pp" deltaDirection="up" />
</div>
```

---

## Anti-padrões

| ❌ Não fazer | ✅ Fazer |
|---|---|
| `bg-red-500`, `text-blue-600` | `<Badge variant="success">`, `var(--primary-600)` |
| `h-10 py-3` em inputs | `<Input>` (h-8 já é padrão) |
| `<Label>` + `<Input>` solto | `<Field label="..." error="...">` |
| `<table>` cru | `<DataTable>` ou classes `hf-table` |
| `alert('Erro')` ou toast custom | `toast.error('Erro')` do sonner |
| `<svg>...</svg>` inline | `<Icon name="..." />` ou `lucide-react` |
| `rounded-xl arbitrário` | `rounded-[var(--radius-sm)]` (4px) ou `-md` (6px) ou `-lg` (8px) |
| Editar token shadcn em globals.css sem alinhar | Adicione em `styles/tokens.css` |

---

## Máscaras BR (`lib/masks.ts`)

```ts
import { masks, unmask, formatBRL, parseBRL } from '@/lib/masks'

masks.cnpj('11222333000100')   // '11.222.333/0001-00'
masks.cpf('12345678900')       // '123.456.789-00'
masks.currency('123456')       // '1.234,56'
masks.date('01012026')         // '01/01/2026'
masks.phone('11999998888')     // '(11) 99999-8888'
masks.cep('01310100')          // '01310-100'
masks.ie('123456789012')       // '123.456.789.012'

unmask('11.222.333/0001-00')   // '11222333000100' — envie ao backend
formatBRL(1234.56)             // 'R$ 1.234,56'
parseBRL('1.234,56')           // 1234.56
```

---

## Dark mode

`ThemeProvider` (next-themes) está em `app/layout.tsx`. Use `useTheme()` em qualquer client component:

```tsx
'use client'
import { useTheme } from 'next-themes'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'

const { theme, setTheme } = useTheme()
<Button size="icon" variant="outline" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
  <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={14} />
</Button>
```

---

## Quando faltar componente

1. Cheque `/design-system` (live showcase) — talvez já exista uma variação.
2. Cheque `components/ui/` — confira o que está exportado.
3. Se realmente novo, **converse antes**: precisa entrar no DS (afeta todo app); não crie ad-hoc na página.
4. Para casos one-off de layout: utilities (`hf-grid-2/3/4`, `hf-tabular`, `hf-mono`) + tokens (`var(--bg-surface)`, etc.).

---

## Migração das páginas existentes

A migração é coordenada via **Ralph autonomous loop**, com uma user story por página em `prd.json` na raiz do projeto. Ver `progress.txt` para status atual.

Quando migrar uma página:

1. Leia o componente atual sem alterar nada.
2. Identifique cores cruas, heights manuais, `<Label>+<Input>` soltos, `<table>` cru.
3. Substitua **mantendo a lógica idêntica** — funções de submit, fetch, contexts, navigation, validação.
4. Rode `npm run build` para validar tipos.
5. Visualmente teste no browser (`npm run dev`).

**O que NÃO mudar:**
- `lib/api.ts` calls
- `AuthContext`/`TenantContext` usage
- `react-hook-form + zod` schemas
- Rotas, navigation, redirects
- Lógica de negócio

**O que mudar:**
- Imports → puxar dos novos componentes
- Classes Tailwind cruas → tokens semânticos
- Markup `<label>+<input>` → `<Field>+<Input>`
- Tabelas → `<DataTable>`
- Loading states → `<Skeleton>` / `<Spinner>`
- Empty states → `<EmptyState>`
- Toasts → `sonner`
