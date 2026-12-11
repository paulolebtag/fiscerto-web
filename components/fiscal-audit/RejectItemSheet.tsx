"use client";

import * as React from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetBody,
  SheetFooter,
} from "@/components/ui/sheet";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export interface RejectableItem {
  item_id: string;
  item_nitem: number;
  item_xprod: string;
  item_cean: string | null;
  item_ncm: string | null;
  item_cest: string | null;
  item_cfop: string | null;
  item_pis: string | null;
  item_cofins: string | null;
  // Redesign NCM: valores esperados pela base (preenchidos pelo motor Evaluate-Item)
  item_resolved_ncm?: string | null;
  item_resolved_cest?: string | null;
  // Esperado por campo, já derivado de item_adequacao_detail.fields[] no ReviewView.
  expected?: {
    ncm?: string | null;
    cest?: string | null;
    cfop?: string | null;
    pis?: string | null;
    cofins?: string | null;
  } | null;
}

/** Hint "Esperado pela base: X" — só aparece quando o motor resolveu o valor. */
function expectedHint(v: string | null | undefined): string | undefined {
  return v ? `Esperado pela base: ${v}` : undefined;
}

interface ReviewResponse {
  success: boolean;
  all_reviewed: boolean;
  report?: {
    aprovadas: number;
    desaprovadas: number;
    total_validations: number;
    avg_score: number | null;
    conformity_pct: number | null;
  };
}

export interface RejectItemSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: RejectableItem | null;
  auditId: string;
  onRejected: (itemId: string, report?: ReviewResponse["report"]) => void;
}

/**
 * Sheet lateral para reprovar um item com edição completa de campos.
 * Ao salvar, envia /fiscal-audit/review com approved=false + correction.
 */
export function RejectItemSheet({
  open,
  onOpenChange,
  item,
  auditId,
  onRejected,
}: RejectItemSheetProps) {
  const [xprod, setXprod] = React.useState("");
  const [cean, setCean] = React.useState("");
  const [ncm, setNcm] = React.useState("");
  const [cest, setCest] = React.useState("");
  const [cfop, setCfop] = React.useState("");
  const [pis, setPis] = React.useState("");
  const [cofins, setCofins] = React.useState("");
  const [comment, setComment] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (item) {
      setXprod(item.item_xprod || "");
      setCean(item.item_cean || "");
      setNcm(item.item_ncm || "");
      setCest(item.item_cest || "");
      setCfop(item.item_cfop || "");
      setPis(item.item_pis || "");
      setCofins(item.item_cofins || "");
      setComment("");
    }
  }, [item]);

  const submit = async () => {
    if (!item || comment.trim().length === 0) return;
    setSaving(true);
    try {
      const res = await api.post<ReviewResponse>("/fiscal-audit/review", {
        item_id: item.item_id,
        audit_id: auditId,
        approved: false,
        comment: comment.trim(),
        correction: {
          xprod: xprod.trim(),
          cean: cean.trim(),
          ncm: ncm.trim(),
          cest: cest.trim(),
          cfop: cfop.trim(),
          pis: pis.trim(),
          cofins: cofins.trim(),
        },
      });
      toast.success("Item reprovado com correção registrada");
      onRejected(item.item_id, res.report);
      onOpenChange(false);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Falha ao salvar reprovação");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>
            Reprovar item {item ? `#${item.item_nitem}` : ""}
          </SheetTitle>
          <SheetDescription>
            Corrija os campos que estão divergentes do que foi declarado e
            justifique a reprovação. Estas alterações ficarão registradas para os
            administradores do sistema.
          </SheetDescription>
        </SheetHeader>
        <SheetBody>
          <div className="space-y-4">
            <Field
              label="Nome do produto"
              required
              hint="Como deveria aparecer na nossa base"
            >
              <Textarea
                value={xprod}
                onChange={(e) => setXprod(e.target.value)}
                rows={2}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="GTIN/EAN">
                <Input
                  value={cean}
                  onChange={(e) => setCean(e.target.value)}
                  placeholder="13 dígitos"
                />
              </Field>
              <Field label="NCM" hint={expectedHint(item?.expected?.ncm ?? item?.item_resolved_ncm)}>
                <Input
                  value={ncm}
                  onChange={(e) => setNcm(e.target.value)}
                  placeholder="8 dígitos"
                />
              </Field>
              <Field label="CEST" hint={expectedHint(item?.expected?.cest ?? item?.item_resolved_cest)}>
                <Input
                  value={cest}
                  onChange={(e) => setCest(e.target.value)}
                  placeholder="7 dígitos"
                />
              </Field>
              <Field label="CFOP" hint={expectedHint(item?.expected?.cfop)}>
                <Input
                  value={cfop}
                  onChange={(e) => setCfop(e.target.value)}
                  placeholder="4 dígitos"
                />
              </Field>
              <Field label="PIS" hint={expectedHint(item?.expected?.pis)}>
                <Input
                  value={pis}
                  onChange={(e) => setPis(e.target.value)}
                  placeholder="Código PIS"
                />
              </Field>
              <Field label="COFINS" hint={expectedHint(item?.expected?.cofins)}>
                <Input
                  value={cofins}
                  onChange={(e) => setCofins(e.target.value)}
                  placeholder="Código COFINS"
                />
              </Field>
            </div>
            <Field
              label="Comentário"
              required
              hint="Explique por que você discorda da avaliação (obrigatório)"
            >
              <Textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={4}
                placeholder="Ex: o produto na base é uma versão diferente; o GTIN cadastrado é de outra apresentação..."
              />
            </Field>
          </div>
        </SheetBody>
        <SheetFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button
            onClick={submit}
            disabled={saving || comment.trim().length === 0}
          >
            {saving && <Spinner size={12} />}
            {saving ? "Salvando..." : "Salvar reprovação"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
