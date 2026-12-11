"use client";

import * as React from "react";
import { masks, type MaskFn, type MaskName } from "@/lib/masks";
import { Input } from "@/components/ui/input";

export interface MaskedInputProps
  extends Omit<React.ComponentProps<typeof Input>, "onChange" | "value" | "defaultValue"> {
  mask: MaskName | MaskFn;
  value?: string;
  defaultValue?: string;
  /** Callback que recebe { formatted, raw } */
  onValueChange?: (next: { formatted: string; raw: string }) => void;
  /** Compat. com react-hook-form: onChange tradicional */
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

/**
 * Input com máscara BR (cnpj, cpf, currency, date, phone, cep, ie).
 * Compatível com react-hook-form via `register("campo")` ou Controller.
 *
 * Exemplo:
 *   <MaskedInput mask="cnpj" placeholder="00.000.000/0000-00" {...register("cnpj")} />
 */
export const MaskedInput = React.forwardRef<HTMLInputElement, MaskedInputProps>(
  function MaskedInput({ mask, value, defaultValue, onChange, onValueChange, ...rest }, ref) {
    const fn: MaskFn = typeof mask === "function" ? mask : masks[mask];

    const isControlled = value !== undefined;
    const [internal, setInternal] = React.useState(() => fn(String(defaultValue ?? "")));

    React.useEffect(() => {
      if (isControlled) return;
      // nothing — uncontrolled
    }, [isControlled]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const masked = fn(e.target.value);
      if (!isControlled) setInternal(masked);
      const raw = masked.replace(/\D/g, "");
      onValueChange?.({ formatted: masked, raw });
      // Repassa para react-hook-form
      if (onChange) {
        const synthetic = {
          ...e,
          target: { ...e.target, value: masked },
          currentTarget: { ...e.currentTarget, value: masked },
        };
        onChange(synthetic as React.ChangeEvent<HTMLInputElement>);
      }
    };

    const display = isControlled ? fn(String(value ?? "")) : internal;

    return <Input ref={ref} value={display} onChange={handleChange} {...rest} />;
  }
);
