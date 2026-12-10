import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CheckCheck, Copy, ExternalLink, Hand, Info } from 'lucide-react';
import { Button } from '@evoapi/design-system';
import { errorMessage, formatRelative } from './labels';
import { Empty, ErrorNotice, Loading, MessagePreview, ProfileAvatar } from './shared';
import { socialSellingApi, type Prospect } from './socialSellingApi';

type Props = { inboxId: string; refreshKey: number; canUpdate: boolean; onOpen: (id: string) => void; onChanged: () => void };

export function ManualTab({ inboxId, refreshKey, canUpdate, onOpen, onChanged }: Props) {
  const [items, setItems] = useState<Prospect[]>();
  const [error, setError] = useState<string>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState<string>();

  useEffect(() => {
    let alive = true;
    setError(undefined);
    socialSellingApi.prospects(inboxId, { status: 'abordagem_manual', per_page: 100 })
      .then(result => alive && setItems(result.data))
      .catch(err => alive && setError(errorMessage(err, 'Não foi possível carregar a fila manual.')));
    return () => { alive = false; };
  }, [inboxId, refreshKey, retry]);

  const copy = async (prospect: Prospect) => {
    try {
      await navigator.clipboard.writeText(prospect.opening_message || '');
      toast.success('Mensagem copiada. Cole no Direct.');
    } catch {
      toast.error('Não foi possível copiar. Selecione o texto e copie à mão.');
    }
  };

  const markSent = async (prospect: Prospect) => {
    setBusy(prospect.id);
    try {
      await socialSellingApi.action(inboxId, prospect.id, 'mark_sent');
      setItems(current => current?.filter(item => item.id !== prospect.id));
      toast.success(`@${prospect.username} marcado como enviado. Quando responder, a IA assume.`);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <div className="grid gap-4">
      <div className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
        <p className="text-foreground">
          A API do Instagram só envia mensagem a quem já escreveu para a Incon. Estes perfis foram aprovados na triagem,
          mas nunca conversaram com a gente: copie a mensagem, envie pelo Direct e marque como enviado.
          Quando a pessoa responder, a conversa entra no Evo e o agente continua dali.
        </p>
      </div>
      {error && <ErrorNotice message={error} onRetry={() => setRetry(value => value + 1)} />}
      {!items && !error && <Loading label="Carregando fila manual…" />}
      {items && !items.length && (
        <Empty title="Nada para enviar à mão" icon={<Hand className="h-5 w-5" aria-hidden />}>
          Quando um perfil aprovado ainda não tiver conversa com a Incon, ele aparece aqui com a mensagem pronta.
        </Empty>
      )}
      {!!items?.length && (
        <ul className="grid gap-4 md:grid-cols-2">
          {items.map(prospect => (
            <li key={prospect.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <ProfileAvatar username={prospect.username} src={prospect.dossier?.profile_picture_url} size={40} />
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(prospect.id)}>
                  <p className="truncate font-medium text-foreground hover:underline">@{prospect.username}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {prospect.display_name || 'Sem nome'} · na fila {formatRelative(prospect.updated_at)}
                  </p>
                </button>
              </div>
              {prospect.dossier?.gancho && (
                <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">Gancho:</span> {prospect.dossier.gancho}</p>
              )}
              <div className="rounded-lg bg-muted/50 p-3">
                <MessagePreview text={prospect.opening_message} empty="Mensagem ainda não gerada." />
              </div>
              <div className="mt-auto flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => copy(prospect)} disabled={!prospect.opening_message}>
                  <Copy className="mr-1.5 h-4 w-4" aria-hidden /> Copiar mensagem
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <a href={`https://ig.me/m/${prospect.username}`} target="_blank" rel="noreferrer">
                    <ExternalLink className="mr-1.5 h-4 w-4" aria-hidden /> Abrir Direct
                  </a>
                </Button>
                <Button size="sm" variant="ghost" asChild>
                  <a href={`https://instagram.com/${prospect.username}`} target="_blank" rel="noreferrer">Ver perfil</a>
                </Button>
                {canUpdate && (
                  <Button size="sm" className="ml-auto" onClick={() => markSent(prospect)} disabled={busy === prospect.id}>
                    <CheckCheck className="mr-1.5 h-4 w-4" aria-hidden /> Marcar como enviado
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
