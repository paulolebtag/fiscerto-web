# Fiscerto — web app and design system

Fiscerto (formerly Hubfiscal) was a tax-audit SaaS for Brazilian accounting firms. Accountants download their clients' invoices, and the product audits each client's **product catalog**: it checks that every product carries the right NCM (Brazil's tax classification code) and flags what needs a human answer.

I co-founded it and designed the product. This repository is the part I designed and built: the **Next.js web app** (68 routes) and its **design system**. The product was discontinued in October 2026; this is a cleaned, read-only copy published as a portfolio sample. The back end (n8n + PostgreSQL), the classification engine and the Windows desktop app are not included, so the app will not run against real data.

— Paulo Lebtag · [paulo.lebtag.com](https://paulo.lebtag.com) · [LinkedIn](https://www.linkedin.com/in/paulolebtag/)

## What to look at

| Where | What it shows |
|---|---|
| `app/design-system/page.tsx` → `/design-system` | Live showcase of the design system: tokens, components, data-dense patterns |
| `DESIGN_SYSTEM.md` | The rules (in Portuguese): principles, tokens, file structure |
| `app/styles/tokens.css`, `app/styles/components.css` | OKLCH color tokens, type, spacing, radius, shadows; light and dark themes |
| `components/ui/` | 48 components (shadcn/Radix base, restyled to the system) |
| `app/(app)/` | The product: companies, certificates, catalog audit, credits, billing, settings, master (owner) panels |
| `lib/` | Brazilian masks and validators (CPF/CNPJ), CSV import, branding for white-label resellers, security headers; 31 test files |

## Design decisions worth reading the code for

- **High density on purpose.** Accountants scan a lot per screen: 32 px controls, 30–36 px table rows, tabular numbers for every fiscal value.
- **Semantic tokens only.** Components consume `--bg-surface`, `--text-primary`, `--primary-600`; light and dark come for free. No hard-coded colors and no raw `<table>`: those are rules, not suggestions.
- **The catalog is the center, not the invoice.** The same "RICE 5KG" shows up thousands of times across two years of invoices; it should be audited once. The UI is built around the unique product list, and pricing followed (per new product, not per invoice).
- **Ask instead of guessing.** When the engine is not sure about a product's NCM, it abstains and turns it into a question for the accountant, grouped by company so one answer can close many items. In a test on 1,000 unseen products from a real client, the engine reached 99.4% precision at 80.9% coverage.
- **Secrets never reach the web.** A client's digital certificate stays in a local vault on the accountant's desktop; the web app only triggers actions and shows "has / doesn't have" a credential.
- **White-label.** Resellers can apply their own logo, title and colors (`lib/branding.ts`, `components/providers/BrandingProvider.tsx`).

## Stack

Next.js 16 (App Router), React 19, TypeScript, Radix UI / shadcn, react-hook-form + zod, Vitest. Built with Claude Code.

## Running it

```bash
npm install
cp .env.example .env.local   # all values are placeholders
npm run dev                  # then open http://localhost:3000/design-system
```

The design-system page renders without a back end. Most product screens call API routes that proxy to the (not included) n8n back end.

## Note on this copy

Published without git history. Infrastructure URLs were replaced with `example.com`, all keys live in environment variables, and every CPF/CNPJ in the code is a test value.
