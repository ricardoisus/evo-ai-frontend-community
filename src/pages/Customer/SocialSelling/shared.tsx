import { useState, type MouseEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Inbox as InboxIcon, Loader2 } from 'lucide-react';
import { Button } from '@evoapi/design-system';
import { OPENING_CHANNEL, STATUS, TONE_CLASS, TONE_DOT, errorMessage, initials, paragraphs } from './labels';
import { socialSellingApi, type Prospect, type ProspectStatus } from './socialSellingApi';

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

export function FilterChip({ active, onClick, label, count, title, warn }: {
  active: boolean; onClick: () => void; label: string; count?: number; title?: string; warn?: boolean;
}) {
  const idle = warn
    ? 'border-amber-500/40 bg-amber-500/5 text-amber-800 dark:text-amber-300 hover:border-amber-500/70'
    : 'border-border bg-background text-muted-foreground hover:border-foreground/40 hover:text-foreground';
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active
        ? 'border-foreground bg-foreground text-background' : idle}`}
    >
      {label}
      {count !== undefined && <span className={`tabular-nums ${active ? 'opacity-80' : 'opacity-70'}`}>{count}</span>}
    </button>
  );
}

/** Por onde a abertura saiu e, se o envio pelo navegador ficou incerto, os botões para conferir. */
export function OpeningCell({ inboxId, prospect, canUpdate, onChanged }: {
  inboxId: string; prospect: Prospect; canUpdate: boolean; onChanged: (prospect: Prospect) => void;
}) {
  const [busy, setBusy] = useState(false);
  const channel = prospect.opening_channel ? OPENING_CHANNEL[prospect.opening_channel] ?? prospect.opening_channel : null;

  const check = async (event: MouseEvent, sent: boolean) => {
    event.stopPropagation();
    const question = sent
      ? `Confirmar que a abertura para @${prospect.username} chegou no Direct?`
      : `A abertura para @${prospect.username} não chegou? O contato vai para Enviar à mão, com a mensagem pronta.`;
    if (!window.confirm(question)) return;
    setBusy(true);
    try {
      const next = await socialSellingApi.checkOpening(inboxId, prospect.id, sent);
      toast.success(sent ? 'Abertura confirmada.' : 'Enviado para Enviar à mão.');
      onChanged(next);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-1">
      <span className="text-muted-foreground">{channel ?? '—'}</span>
      {prospect.opening_uncertain && (
        <>
          <span className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE_CLASS.warning}`}
            title="O navegador não confirmou se a mensagem saiu. Confira no Direct do Instagram.">
            <AlertTriangle className="h-3 w-3" aria-hidden /> Envio incerto
          </span>
          {canUpdate && (
            <span className="flex gap-1" role="group" aria-label={`Conferir envio para @${prospect.username}`} onKeyDown={event => event.stopPropagation()}>
              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={busy} onClick={event => check(event, true)}>Saiu</Button>
              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={busy} onClick={event => check(event, false)}>Não saiu</Button>
            </span>
          )}
        </>
      )}
    </div>
  );
}
