import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, Users } from 'lucide-react';
import { Button, Input } from '@evoapi/design-system';
import { ORIGIN, STATUS, STATUS_ORDER, errorMessage, formatRelative } from './labels';
import { Empty, ErrorNotice, Loading, ProfileAvatar, StatusBadge } from './shared';
import { socialSellingApi, type Prospect, type ProspectStatus, type Stats } from './socialSellingApi';

const PER_PAGE = 25;

type Props = {
  inboxId: string;
  stats?: Stats;
  refreshKey: number;
  onOpen: (id: string) => void;
};

function lastActivity(prospect: Prospect) {
  const times = [prospect.last_incoming_at, prospect.last_outgoing_at, prospect.updated_at].filter(Boolean) as string[];
  return times.sort().at(-1) ?? null;
}

export function ProspectsTab({ inboxId, stats, refreshKey, onOpen }: Props) {
  const [statuses, setStatuses] = useState<ProspectStatus[]>([]);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Prospect[]>();
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => { setDebounced(query.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let alive = true;
    setError(undefined);
    socialSellingApi.prospects(inboxId, {
      status: statuses.length ? statuses.join(',') : undefined,
      q: debounced || undefined,
      page,
      per_page: PER_PAGE,
    }).then(result => {
      if (!alive) return;
      setItems(result.data);
      setTotal(result.meta?.total ?? result.data.length);
    }).catch(err => alive && setError(errorMessage(err, 'Não foi possível carregar os contatos.')));
    return () => { alive = false; };
  }, [inboxId, statuses, debounced, page, refreshKey, retry]);

  const toggle = (status: ProspectStatus) => {
    setPage(1);
    setStatuses(current => current.includes(status) ? current.filter(item => item !== status) : [...current, status]);
  };

  const counts = stats?.by_status ?? {};
  const visible = STATUS_ORDER.filter(status => (counts[status] ?? 0) > 0 || statuses.includes(status));
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Buscar por @ ou nome"
            placeholder="Buscar por @ ou nome"
            value={query}
            onChange={event => setQuery(event.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por status">
          <FilterChip active={!statuses.length} onClick={() => { setStatuses([]); setPage(1); }} label="Todos" />
          {visible.map(status => (
            <FilterChip
              key={status}
              active={statuses.includes(status)}
              onClick={() => toggle(status)}
              label={STATUS[status].label}
              count={counts[status] ?? 0}
            />
          ))}
        </div>
      </div>

      {error && <ErrorNotice message={error} onRetry={() => setRetry(value => value + 1)} />}
      {!items && !error && <Loading label="Carregando contatos…" />}
      {items && !items.length && (
        <Empty title={statuses.length || debounced ? 'Nenhum contato com esses filtros' : 'Nenhum contato ainda'} icon={<Users className="h-5 w-5" aria-hidden />}>
          {statuses.length || debounced
            ? 'Limpe os filtros para ver todos.'
            : 'Adicione perfis (novos seguidores ou uma lista) e a triagem começa sozinha.'}
        </Empty>
      )}
      {!!items?.length && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Perfil</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Triagem</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Origem</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Follow-ups</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Última atividade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map(prospect => (
                  <tr
                    key={prospect.id}
                    tabIndex={0}
                    onClick={() => onOpen(prospect.id)}
                    onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(prospect.id); } }}
                    className="cursor-pointer transition-colors hover:bg-muted/40 focus-visible:bg-muted/60 focus-visible:outline-none"
                    aria-label={`Abrir @${prospect.username}`}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <ProfileAvatar username={prospect.username} src={prospect.dossier?.profile_picture_url} />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">@{prospect.username}</p>
                          {prospect.display_name && <p className="truncate text-xs text-muted-foreground">{prospect.display_name}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={prospect.status} /></td>
                    <td className="max-w-[220px] px-4 py-3">
                      <p className="text-foreground">
                        {prospect.decision === 'abordar' ? 'Abordar' : prospect.decision === 'nao_abordar' ? 'Não abordar' : '—'}
                      </p>
                      {prospect.decision_reason && <p className="truncate text-xs text-muted-foreground" title={prospect.decision_reason}>{prospect.decision_reason}</p>}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{ORIGIN[prospect.origin] ?? prospect.origin}</td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">{prospect.followups_sent}/{prospect.max_followups}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatRelative(lastActivity(prospect))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            <span>{total} contato{total === 1 ? '' : 's'}</span>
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

function FilterChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count?: number }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active
        ? 'border-foreground bg-foreground text-background'
        : 'border-border bg-background text-muted-foreground hover:border-foreground/40 hover:text-foreground'}`}
    >
      {label}
      {count !== undefined && <span className={`tabular-nums ${active ? 'opacity-80' : 'opacity-70'}`}>{count}</span>}
    </button>
  );
}
