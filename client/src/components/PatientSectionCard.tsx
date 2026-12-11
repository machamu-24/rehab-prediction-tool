import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { SectionDef } from "@/lib/patientFields";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./ui/collapsible";

export function PatientSectionCard({
  section,
  inputs,
  requiredFields,
  open,
  onOpenChange,
  children,
}: {
  section: SectionDef;
  inputs: Record<string, unknown>;
  requiredFields: ReadonlySet<string>;
  open?: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const required = section.fields.filter(field =>
    requiredFields.has(field.key)
  );
  const fields = required.length > 0 ? required : section.fields;
  const filled = fields.filter(({ key }) => {
    const value = inputs[key];
    return value != null && (typeof value !== "string" || value.trim() !== "");
  }).length;
  const [initialOpen] = useState(
    () => required.length > 0 && filled < fields.length
  );

  return (
    <Collapsible
      open={open ?? initialOpen}
      onOpenChange={onOpenChange}
      className="rounded-lg border bg-card"
    >
      <h2>
        <CollapsibleTrigger
          type="button"
          className="group flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
        >
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground group-data-[state=open]:rotate-90"
          />
          <span className="min-w-0 flex-1 text-sm font-semibold">
            {section.section}
          </span>
          <span
            aria-hidden="true"
            className="hidden h-1 w-9 shrink-0 overflow-hidden rounded-full bg-muted sm:block"
          >
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${(100 * filled) / fields.length}%` }}
            />
          </span>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {required.length > 0 ? "必須" : "任意"} {filled}/{fields.length}
          </span>
        </CollapsibleTrigger>
      </h2>
      <CollapsibleContent className="space-y-3 border-t p-3">
        {section.description && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {section.description}
          </p>
        )}
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
