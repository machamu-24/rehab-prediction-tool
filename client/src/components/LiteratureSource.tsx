import { ExternalLink } from "lucide-react";

export function LiteratureSource({
  source,
  sourceUrl,
  ruleName,
  action = "原著を読む",
  missingUrlNote,
}: {
  source?: string | null;
  sourceUrl?: string | null;
  ruleName: string;
  action?: string;
  missingUrlNote?: string;
}) {
  const citation = source?.trim();
  const url = sourceUrl?.trim();
  const href =
    url && /^https?:\/\//i.test(url) && URL.canParse(url) ? url : undefined;

  if (!href) {
    if (!citation && !missingUrlNote) return null;
    return (
      <div className="space-y-1 border-t pt-2">
        <p className="text-xs font-medium text-muted-foreground">
          {missingUrlNote ?? "出典（原著URL未登録）"}
        </p>
        {citation && (
          <p className="text-sm text-foreground [overflow-wrap:anywhere]">
            {citation}
          </p>
        )}
      </div>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="block rounded-md border border-blue-200 bg-blue-50/60 px-3 py-2.5 text-blue-800 hover:bg-blue-50 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-950 dark:hover:text-blue-100 dark:focus-visible:outline-blue-300"
    >
      <span className="flex items-center justify-between gap-2 text-xs font-semibold">
        {action}
        <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
      </span>
      <span className="mt-1 block text-base font-semibold leading-snug underline underline-offset-4 [overflow-wrap:anywhere]">
        {citation || ruleName}
      </span>
      <span className="sr-only">（新しいタブで開きます）</span>
    </a>
  );
}
