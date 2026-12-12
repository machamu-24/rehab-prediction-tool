import { cn } from "@/lib/utils";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export function LiteratureResultDisclosure({
  name,
  summary,
  accent,
  trailing,
  children,
}: {
  name: string;
  summary: string;
  accent: string;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  return (
    <details className="group/result relative min-w-0 rounded-md border bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md py-2 pr-2 pl-3 text-left hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden="true"
          className={`absolute inset-y-1 left-0 w-0.5 rounded-full ${accent}`}
        />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block font-semibold",
              trailing
                ? "break-words text-base leading-snug"
                : "truncate text-sm group-open/result:whitespace-normal group-open/result:break-words"
            )}
            title={name}
          >
            {name}
          </span>
          <span
            className="block truncate text-xs text-muted-foreground group-open/result:whitespace-normal group-open/result:break-words"
            title={summary}
          >
            {summary}
          </span>
        </span>
        {trailing}
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground group-open/result:rotate-90"
        />
      </summary>
      <div className="min-w-0 border-t p-3">{children}</div>
    </details>
  );
}
