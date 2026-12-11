"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";

export interface DropzoneProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "onDrop" | "title"> {
  accept?: string;
  multiple?: boolean;
  maxSize?: number;
  onFiles: (files: File[]) => void;
  title?: React.ReactNode;
  hint?: React.ReactNode;
  cta?: React.ReactNode;
}

/** File dropzone com drag&drop + click to browse. */
export function Dropzone({
  accept,
  multiple = true,
  maxSize,
  onFiles,
  title,
  hint,
  cta,
  className,
  ...props
}: DropzoneProps) {
  const [dragOver, setDragOver] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    let files = Array.from(fileList);
    if (maxSize) files = files.filter((f) => f.size <= maxSize);
    if (!multiple) files = files.slice(0, 1);
    if (files.length > 0) onFiles(files);
  };

  return (
    <div
      className={cn("hf-dropzone", dragOver && "dragover", className)}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        handleFiles(e.dataTransfer.files);
      }}
      onClick={() => inputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      {...props}
    >
      <div className="hf-dropzone-icon">
        <Icon name="upload" size={18} />
      </div>
      <div>
        <div className="text-[13px] font-medium text-foreground">
          {title ?? "Arraste arquivos aqui"}
        </div>
        {cta && (
          <div className="mt-0.5 text-[12px] text-[var(--text-tertiary)]">
            ou{" "}
            <span className="text-[var(--text-link)] underline">{cta}</span>
          </div>
        )}
        {hint && (
          <div className="mt-2 text-[11px] text-[var(--text-tertiary)]">{hint}</div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
