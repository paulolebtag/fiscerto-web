import * as React from "react";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";

export interface FieldProps {
  label?: React.ReactNode;
  required?: boolean;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  success?: React.ReactNode;
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Field wrapper padrão do DS — label + controle + hint/error/success.
 * Use SEMPRE em formulários. Não use só `<Label>+<Input>` solto.
 */
export function Field({
  label,
  required,
  hint,
  error,
  success,
  htmlFor,
  children,
  className,
}: FieldProps) {
  return (
    <div className={cn("hf-field", className)}>
      {label && (
        <label className="hf-label" htmlFor={htmlFor}>
          {label}
          {required && <span className="req">*</span>}
        </label>
      )}
      {children}
      {error && (
        <div className="hf-error-msg">
          <Icon name="alertCircle" size={11} />
          {error}
        </div>
      )}
      {success && !error && (
        <div className="hf-success-msg">
          <Icon name="checkCircle" size={11} />
          {success}
        </div>
      )}
      {hint && !error && !success && <div className="hf-help">{hint}</div>}
    </div>
  );
}
