import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Copy, SlidersHorizontal } from 'lucide-react';
import { Button } from '@evoapi/design-system';
import { trackingApi, type Delivery, type Destination, type HistoryQuery } from './trackingApi';
import { Choices, Empty, ErrorNotice, Loading } from './shared';
import { formatDate } from './format';
import { toFailure, type Failure } from './failure';
import { EVENTS, ORIGINS, STATUSES } from './options';

const FILTER_MODES = ['observation', 'production'] as const;
const tone: Record<string, string> = {
  accepted: 'wt-badge-on', uncertain: 'wt-badge-warn', retryable: 'wt-badge-warn', configuration_error: 'wt-badge-error',
  rejected: 'wt-badge-error', exhausted: 'wt-badge-error',
};
const NO_FILTERS = { status: '', dataset_id: '', mode: '', origin: '', event_name: '', from: '', to: '' };

// The date fields are whole days in the operator's time zone.
// An empty or unreadable date (a year typed with an extra digit) sets no bound.
const dayBound = (day: string, time: string) => {
  const bound = new Date(`${day}T${time}`);
  return Number.isNaN(bound.getTime()) ? undefined : bound.toISOString();
};

export function DeliveryHistory({ inbox, destinations, events = [], compact = false, canRetry = false }: {
  inbox: string; destinations: Destination[]; events?: string[]; compact?: boolean; canRetry?: boolean;
}) {
  const { t, i18n } = useTranslation('whatsappTracking');
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState('');
  const [failure, setFailure] = useState<Failure>();
  const shown = useRef('');

  useEffect(() => {
    let live = true;
    const query: HistoryQuery = {
      page,
      status: filters.status || undefined,
      dataset_id: filters.dataset_id || undefined,
      mode: filters.mode || undefined,
      origin: filters.origin || undefined,
      event_name: filters.event_name || undefined,
      from: dayBound(filters.from, '00:00:00'),
      to: dayBound(filters.to, '23:59:59'),
    };
    const key = JSON.stringify([inbox, query]);
    // Refreshing the same query keeps the list, and the scroll position, on screen.
    const another = key !== shown.current;
    if (another) setLoading(true);
    setFailure(undefined);
    void trackingApi.history(inbox, query)
      .then(({ data, meta }) => {
        if (!live) return;
        shown.current = key;
        setDeliveries(data);
        setPages(Math.max(1, Math.ceil(meta.total_count / meta.per_page)));
      }).catch(error => {
        if (!live) return;
        if (another) {
          // The list on screen no longer belongs to any query.
          setDeliveries([]);
          shown.current = '';
        }
        setFailure(toFailure(error));
      }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [inbox, page, filters, reload]);

  const filter = (key: keyof typeof NO_FILTERS, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(1);
  };
  async function retry(id: string) {
    setRetrying(id);
    try {
      await trackingApi.retry(inbox, id);
      toast.success(t('history.retried'));
    } catch (error) {
      // A refused attempt says nothing about the list on screen: keep it.
      const { kind } = toFailure(error);
      toast.error(kind === 'conflict' ? t('history.retryRefused') : t(kind === 'forbidden' ? 'errors.forbidden' : 'errors.action'));
    } finally {
      setRetrying('');
      setReload(value => value + 1);
    }
  }
  async function copy(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      toast.success(t('history.copied'));
    } catch { toast.error(t('history.copyFailed')); }
  }

  const missing = t('history.notRecorded');
  const date = (value: string) => formatDate(value, i18n.language);
  const origin = (item: Delivery) => item.origin ? t(`origins.${item.origin}`) : missing;
  const badge = (item: Delivery) =>
    <span className={`wt-badge ${tone[item.status] || ''}`}>{t(`statuses.${item.status}`, { defaultValue: item.status })}</span>;
  const main = (item: Delivery): Array<[string, string]> => [
    ['origin', origin(item)],
    ['rule', item.rule_name || missing],
    ['eventTime', item.event_time ? date(item.event_time) : missing],
    ['mode', t(`deliveryModes.${item.mode}`)],
  ];
  const detail = (item: Delivery): Array<[string, string]> => [
    ['trigger', item.trigger ? t(`triggers.${item.trigger}`) : missing],
    ...(item.stage_name ? [['stage', item.stage_name] as [string, string]] : []),
    ['destination', destinations.find(destination => destination.dataset_id === item.dataset_id)?.name || item.dataset_id],
    ['recorded', date(item.created_at)],
    ['attempts', String(item.attempt_count)],
  ];
  const list = (fields: Array<[string, string]>) =>
    fields.map(([key, value]) => <div key={key}><dt>{t(`history.${key}`)}</dt><dd>{value}</dd></div>);

  const applied = Object.values(filters).filter(Boolean).length;
  const eventNames = [...new Set<string>([...EVENTS, ...events])];
  const ready = !loading && deliveries.length > 0;

  return <div className="wt-history">
    {!compact && <>
      <Button type="button" variant="outline" className="wt-filter-toggle" aria-expanded={showFilters}
        onClick={() => setShowFilters(value => !value)}>
        <SlidersHorizontal size={15} aria-hidden /> {applied ? t('history.filtersCount', { count: applied }) : t('history.filters')}
      </Button>
      <div className={`wt-filters ${showFilters ? 'wt-filters-open' : ''}`}>
        <label>{t('history.status')}<select value={filters.status} onChange={event => filter('status', event.target.value)}>
          <option value="">{t('history.all')}</option><Choices group="statuses" values={STATUSES} />
        </select></label>
        <label>{t('history.origin')}<select value={filters.origin} onChange={event => filter('origin', event.target.value)}>
          <option value="">{t('history.all')}</option><Choices group="origins" values={ORIGINS} />
        </select></label>
        <label>{t('history.event')}<select value={filters.event_name} onChange={event => filter('event_name', event.target.value)}>
          <option value="">{t('history.all')}</option>
          {eventNames.map(name => <option key={name} value={name}>{name}</option>)}
        </select></label>
        <label>{t('history.destination')}<select value={filters.dataset_id} onChange={event => filter('dataset_id', event.target.value)}>
          <option value="">{t('history.all')}</option>
          {destinations.map(item => <option key={item.id} value={item.dataset_id}>{item.name}</option>)}
        </select></label>
        <label>{t('history.mode')}<select value={filters.mode} onChange={event => filter('mode', event.target.value)}>
          <option value="">{t('history.all')}</option><Choices group="deliveryModes" values={FILTER_MODES} />
        </select></label>
        <label>{t('history.from')}<input type="date" value={filters.from} max={filters.to || undefined}
          onChange={event => filter('from', event.target.value)} /></label>
        <label>{t('history.to')}<input type="date" value={filters.to} min={filters.from || undefined}
          onChange={event => filter('to', event.target.value)} /></label>
        {applied > 0 && <Button type="button" variant="ghost" onClick={() => { setFilters(NO_FILTERS); setPage(1); }}>
          {t('history.clear')}
        </Button>}
      </div>
    </>}
    {failure && <ErrorNotice failure={failure} message={t('errors.history')} onRetry={() => setReload(value => value + 1)} />}
    {loading && <Loading />}
    {!loading && !failure && !deliveries.length &&
      <Empty title={t('history.empty')} help={t(applied ? 'history.emptyFiltered' : 'history.emptyHelp')} />}
    {ready && compact && <ul className="wt-latest">
      {deliveries.slice(0, 5).map(item => <li key={item.id}>
        <strong>{item.event_name}</strong>
        <span>{origin(item)}</span>
        <time dateTime={item.event_time || item.created_at}>{date(item.event_time || item.created_at)}</time>
        {badge(item)}
      </li>)}
    </ul>}
    {ready && !compact && <div className="wt-feed">
      {deliveries.map(item => <article key={item.id}>
        <header>
          <strong>{item.event_name}</strong>
          {badge(item)}
        </header>
        <div className="wt-event-id">
          <span>{t('history.eventId')}</span>
          <code title={item.event_id}>{item.event_id}</code>
          <Button type="button" variant="ghost" size="sm" aria-label={t('history.copy')} title={t('history.copy')}
            onClick={() => void copy(item.event_id)}><Copy size={15} aria-hidden /></Button>
        </div>
        <dl>{list(main(item))}</dl>
        <details>
          <summary>{t('history.details')}</summary>
          <dl>{list(detail(item))}</dl>
          {item.receipts.length > 0 && <>
            <p>{t('history.receipts')}</p>
            <ol>
              {item.receipts.map(receipt => <li key={receipt.attempt_number}>
                {t(`statuses.${receipt.status}`, { defaultValue: receipt.status })}
                {receipt.http_status ? ` · ${t('history.http', { status: receipt.http_status })}` : ''}
                {receipt.error_code ? ` · ${t('history.code', { code: receipt.error_code })}` : ''}
                {receipt.error_subcode ? `/${receipt.error_subcode}` : ''}
              </li>)}
            </ol>
          </>}
        </details>
        {canRetry && item.retryable &&
          <Button variant="outline" size="sm" disabled={Boolean(retrying)} onClick={() => void retry(item.id)}>{t('retry')}</Button>}
      </article>)}
    </div>}
    {!compact && pages > 1 && <div className="wt-actions">
      <Button variant="outline" disabled={loading || page === 1} onClick={() => setPage(value => value - 1)}>{t('history.previous')}</Button>
      <span>{t('history.page', { page, pages })}</span>
      <Button variant="outline" disabled={loading || page >= pages} onClick={() => setPage(value => value + 1)}>{t('history.next')}</Button>
    </div>}
  </div>;
}
