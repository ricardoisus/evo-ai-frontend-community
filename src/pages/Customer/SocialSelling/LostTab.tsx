import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, ShieldCheck, UserX } from 'lucide-react';
import { Button } from '@evoapi/design-system';
import { ORIGIN, ORIGIN_ORDER, errorMessage, formatRelative } from './labels';
import { Empty, ErrorNotice, Loading, ProfileAvatar, StatusBadge } from './shared';
import { socialSellingApi, type Origin, type Prospect, type Stats } from './socialSellingApi';

const PER_PAGE = 25;

type Props = {
  inboxId: string;
  stats?: Stats;
  refreshKey: number;
  canUpdate: boolean;
  onOpen: (id: string) => void;
  onChanged: () => void;
};

/** Quem ficou fora do perfil na triagem ou foi perdido depois, com motivo e data. */
export function LostTab({ inboxId, stats, refreshKey, canUpdate, onOpen, onChanged }: Props) {
  const [origin, setOrigin] = useState<Origin | ''>('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Prospect[]>();
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState<string>();

  useEffect(() => {
    let alive = true;
    setError(undefined);
    socialSellingApi.lost(inboxId, { origin: origin || undefined, page, per_page: PER_PAGE }).then(result => {
      if (!alive) return;
      const count = result.meta?.total ?? result.data.length;
      // página ficou vazia (último item aprovado ou removido): volta para a última página que ainda tem itens
      const last = Math.max(1, Math.ceil(count / PER_PAGE));
      if (!result.data.length && page > last) { setPage(last); return; }
      setItems(result.data);
      setTotal(count);
    }).catch(err => alive && setError(errorMessage(err, 'Não foi possível carregar os perdidos.')));
    return () => { alive = false; };
  }, [inboxId, origin, page, refreshKey, retry]);

  const approve = async (prospect: Prospect) => {
    if (!window.confirm(`Abordar @${prospect.username} mesmo assim? O contato sai de Perdidos e volta para a fila de abertura.`)) return;
    setBusy(prospect.id);
    try {
      await socialSellingApi.action(inboxId, prospect.id, 'approve');
      toast.success(`@${prospect.username} voltou para a fila.`);
      const remaining = (items ?? []).filter(item => item.id !== prospect.id);
      const nextTotal = Math.max(0, total - 1);
      const last = Math.max(1, Math.ceil(nextTotal / PER_PAGE));
      setTotal(nextTotal);
      if (!remaining.length && page > last) {
        setItems(undefined);
        setPage(last); // o total diminuiu e a página atual ficou vazia: volta uma página
      } else {
        setItems(remaining);
      }
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(undefined);
    }
  };

  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const originCounts = stats?.by_origin ?? {};

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Quem a triagem deixou de fora do perfil ou foi perdido depois. Se discordar, use “Abordar mesmo assim”.
        </p>
        <select
          aria-label="Filtrar perdidos por origem"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
          value={origin}
          onChange={event => { setOrigin(event.target.value as Origin | ''); setPage(1); }}
        >
          <option value="">Todas as origens</option>
          {ORIGIN_ORDER.map(item => (
            <option key={item} value={item}>{ORIGIN[item]}{originCounts[item] != null ? ` (${originCounts[item]})` : ''}</option>
          ))}
        </select>
      </div>

      {error && <ErrorNotice message={error} onRetry={() => setRetry(value => value + 1)} />}
      {!items && !error && <Loading label="Carregando perdidos…" />}
      {items && !items.length && (
        <Empty title={origin ? 'Nenhum perdido com essa origem' : 'Nenhum perdido'} icon={<UserX className="h-5 w-5" aria-hidden />}>
          {origin ? 'Escolha outra origem para ver mais.' : 'Quem ficar fora do perfil ou for perdido aparece aqui.'}
        </Empty>
      )}
      {!!items?.length && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <ul className="divide-y divide-border">
            {items.map(prospect => {
              const reason = prospect.lost_reason || prospect.decision_reason;
              const canApprove = canUpdate && !prospect.approached_at;
              return (
                <li key={prospect.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => onOpen(prospect.id)}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`Abrir @${prospect.username}`}
                  >
                    <ProfileAvatar username={prospect.username} src={prospect.dossier?.profile_picture_url} />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-foreground">@{prospect.username}</span>
                        <StatusBadge status={prospect.status} />
                        <span className="text-xs text-muted-foreground">{ORIGIN[prospect.origin] ?? prospect.origin}</span>
                      </span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{reason ? `Motivo: ${reason}` : 'Sem motivo registrado'}</span>
                      <span className="block text-xs text-muted-foreground">Perdido {formatRelative(prospect.lost_at || prospect.updated_at)}</span>
                    </span>
                  </button>
                  {canApprove && (
                    <Button size="sm" variant="outline" disabled={busy === prospect.id} onClick={() => approve(prospect)}>
                      <ShieldCheck className="mr-1.5 h-4 w-4" aria-hidden /> Abordar mesmo assim
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            <span>{total} perdido{total === 1 ? '' : 's'}</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" aria-label="Página anterior" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </Button>
              <span className="tabular-nums">{page} de {pages}</span>
              <Button size="sm" variant="ghost" aria-label="Próxima página" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
