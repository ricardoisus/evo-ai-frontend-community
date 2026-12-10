import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, Users } from 'lucide-react';
import { Button, Input } from '@evoapi/design-system';
import { ORIGIN, ORIGIN_ORDER, SITUATION, SITUATION_ORDER, errorMessage, formatRelative } from './labels';
import { Empty, ErrorNotice, FilterChip, Loading, OpeningCell, ProfileAvatar, StatusBadge } from './shared';
import { socialSellingApi, type Origin, type Prospect, type Situation, type Stats } from './socialSellingApi';

const PER_PAGE = 25;

type Props = {
  inboxId: string;
  stats?: Stats;
  refreshKey: number;
  canUpdate?: boolean;
  onOpen: (id: string) => void;
  onChanged?: () => void;
};

function lastActivity(prospect: Prospect) {
  const times = [prospect.last_incoming_at, prospect.last_outgoing_at, prospect.updated_at].filter(Boolean) as string[];
  return times.sort().at(-1) ?? null;
}

export function ProspectsTab({ inboxId, stats, refreshKey, canUpdate = false, onOpen, onChanged }: Props) {
  const [situations, setSituations] = useState<Situation[]>([]);
  const [origin, setOrigin] = useState<Origin | ''>('');
  const [uncertain, setUncertain] = useState(false);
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
      situation: situations.length ? situations.join(',') : undefined,
      origin: origin || undefined,
      uncertain: uncertain || undefined,
      q: debounced || undefined,
      page,
      per_page: PER_PAGE,
    }).then(result => {
      if (!alive) return;
      setItems(result.data);
      setTotal(result.meta?.total ?? result.data.length);
    }).catch(err => alive && setError(errorMessage(err, 'Não foi possível carregar os contatos.')));
    return () => { alive = false; };
  }, [inboxId, situations, origin, uncertain, debounced, page, refreshKey, retry]);

  const toggle = (situation: Situation) => {
    setPage(1);
    setSituations(current => current.includes(situation) ? current.filter(item => item !== situation) : [...current, situation]);
  };

  const clearAll = () => { setSituations([]); setUncertain(false); setPage(1); };
  const changed = (next: Prospect) => {
    setItems(current => current?.map(item => (item.id === next.id ? { ...item, ...next } : item)));
    onChanged?.();
  };

  const counts = stats?.by_situation ?? {};
  const originCounts = stats?.by_origin ?? {};
  const uncertainCount = stats?.uncertain_openings ?? 0;
  const visible = SITUATION_ORDER.filter(situation => (counts[situation] ?? 0) > 0 || situations.includes(situation));
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const filtered = situations.length || origin || uncertain || debounced;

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
        <select
          aria-label="Filtrar por origem"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
          value={origin}
          onChange={event => { setOrigin(event.target.value as Origin | ''); setPage(1); }}
        >
          <option value="">Todas as origens</option>
          {ORIGIN_ORDER.map(item => (
            <option key={item} value={item}>{ORIGIN[item]}{originCounts[item] != null ? ` (${originCounts[item]})` : ''}</option>
          ))}
        </select>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por situação">
          <FilterChip active={!situations.length && !uncertain} onClick={clearAll} label="Todos" />
          {visible.map(situation => (
            <FilterChip
              key={situation}
              active={situations.includes(situation)}
              onClick={() => toggle(situation)}
              label={SITUATION[situation].label}
              title={SITUATION[situation].hint}
              count={counts[situation] ?? 0}
            />
          ))}
          {(uncertainCount > 0 || uncertain) && (
            <FilterChip
              active={uncertain}
              onClick={() => { setUncertain(value => !value); setPage(1); }}
              label="Envio incerto"
              title="Aberturas pelo navegador que precisam ser conferidas no Instagram"
              count={uncertainCount}
              warn
            />
          )}
        </div>
      </div>

      {error && <ErrorNotice message={error} onRetry={() => setRetry(value => value + 1)} />}
      {!items && !error && <Loading label="Carregando contatos…" />}
      {items && !items.length && (
        <Empty title={filtered ? 'Nenhum contato com esses filtros' : 'Nenhum contato ainda'} icon={<Users className="h-5 w-5" aria-hidden />}>
          {filtered
            ? 'Limpe os filtros para ver todos.'
            : 'Adicione perfis (novos seguidores ou uma lista) e a triagem começa sozinha.'}
        </Empty>
      )}
      {!!items?.length && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Perfil</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Triagem</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Origem</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Abertura</th>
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
                    <td className="px-4 py-3">
                      <OpeningCell inboxId={inboxId} prospect={prospect} canUpdate={canUpdate} onChanged={changed} />
                    </td>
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
