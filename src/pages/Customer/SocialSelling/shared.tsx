import type { ReactNode } from 'react';
import { AlertTriangle, Inbox as InboxIcon, Loader2 } from 'lucide-react';
import { Button } from '@evoapi/design-system';
import { STATUS, TONE_CLASS, TONE_DOT, initials, paragraphs } from './labels';
import type { ProspectStatus } from './socialSellingApi';

export function StatusBadge({ status }: { status: ProspectStatus }) {
  const meta = STATUS[status] ?? { label: status, hint: '', tone: 'muted' as const };
  return (
    <span
      title={meta.hint}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE_CLASS[meta.tone]}`}
    >
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${TONE_DOT[meta.tone]}`} />
      {meta.label}
    </span>
  );
}

export function ProfileAvatar({ username, src, size = 36 }: { username: string; src?: string | null; size?: number }) {
  const style = { width: size, height: size };
  if (src) {
    return <img src={src} alt="" style={style} className="shrink-0 rounded-full object-cover ring-1 ring-border" referrerPolicy="no-referrer" />;
  }
  return (
    <span
      aria-hidden
      style={style}
      className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-fuchsia-500/20 via-rose-500/15 to-amber-400/20 text-[11px] font-semibold text-foreground ring-1 ring-border"
    >
      {initials(username)}
    </span>
  );
}

/** Mensagem como vai aparecer no Direct: cada parágrafo em um balão. */
export function MessagePreview({ text, empty = 'Sem mensagem.' }: { text?: string | null; empty?: string }) {
  const parts = paragraphs(text);
  if (!parts.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="flex flex-col items-end gap-1.5" aria-label="Pré-visualização da mensagem">
      {parts.map((part, index) => (
        <p
          key={index}
          className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-gradient-to-br from-violet-600 to-fuchsia-600 px-3 py-2 text-sm leading-snug text-white shadow-sm"
        >
          {part}
        </p>
      ))}
    </div>
  );
}

export function Loading({ label = 'Carregando…' }: { label?: string }) {
  return (
    <p role="status" className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> {label}
    </p>
  );
}

export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-6 py-12 text-center">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-muted text-muted-foreground">
        {icon ?? <InboxIcon className="h-5 w-5" aria-hidden />}
      </span>
      <p className="font-medium text-foreground">{title}</p>
      {children && <div className="max-w-md text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/5 px-4 py-3 text-sm">
      <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden />
      <span className="flex-1 text-foreground">{message}</span>
      {onRetry && <Button size="sm" variant="outline" onClick={onRetry}>Tentar de novo</Button>}
    </div>
  );
}
