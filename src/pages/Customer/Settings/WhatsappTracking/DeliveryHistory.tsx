import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@evoapi/design-system';
import { trackingApi, type Delivery, type Destination } from './trackingApi';
import { Choices, Empty, ErrorNotice, Loading } from './shared';
import { toFailure, type Failure } from './failure';
import { STATUSES } from './options';

const FILTER_MODES = ['observation', 'production'] as const;
const tone: Record<string, string> = {
  accepted: 'wt-badge-on', uncertain: 'wt-badge-warn', retryable: 'wt-badge-warn', configuration_error: 'wt-badge-error',
  rejected: 'wt-badge-error', exhausted: 'wt-badge-error',
};
const date = (value: string) => new Date(value).toLocaleString('pt-BR');

export function DeliveryHistory({ inbox, destinations, compact = false, canRetry = false }: {
  inbox: string; destinations: Destination[]; compact?: boolean; canRetry?: boolean;
}) {
  const { t } = useTranslation('whatsappTracking');
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [status, setStatus] = useState('');
  const [dataset, setDataset] = useState('');
  const [mode, setMode] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState('');
  const [failure, setFailure] = useState<Failure>();
  useEffect(() => {
    let live = true;
    setLoading(true);
    setFailure(undefined);
    void trackingApi.history(inbox, { page, status: status || undefined, dataset_id: dataset || undefined, mode: mode || undefined })
      .then(({ data, meta }) => {
        if (!live) return;
        setDeliveries(data);
        setPages(Math.max(1, Math.ceil(meta.total_count / meta.per_page)));
      }).catch(error => { if (live) setFailure(toFailure(error)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [inbox, page, status, dataset, mode, reload]);
  async function retry(id: string) {
    setRetrying(id);
    try {
      await trackingApi.retry(inbox, id);
      toast.success(t('history.retried'));
      setReload(value => value + 1);
    } catch (error) {
      // A refused attempt says nothing about the list on screen: keep it.
      const { kind } = toFailure(error);
      toast.error(kind === 'conflict' ? t('history.retryRefused') : t(kind === 'forbidden' ? 'errors.forbidden' : 'errors.action'));
      setReload(value => value + 1);
    } finally { setRetrying(''); }
  }
  const missing = t('history.notRecorded');
  const fields = (item: Delivery): Array<[string, string]> => [
    ['origin', item.origin ? t(`origins.${item.origin}`) : missing],
    ['rule', item.rule_name || missing],
    ['trigger', item.trigger ? t(`triggers.${item.trigger}`) : missing],
    ...(item.stage_name ? [['stage', item.stage_name] as [string, string]] : []),
    ['destination', destinations.find(destination => destination.dataset_id === item.dataset_id)?.name || item.dataset_id],
    ['mode', t(`deliveryModes.${item.mode}`)],
    ['eventTime', item.event_time ? date(item.event_time) : missing],
    ['recorded', date(item.created_at)],
    ['attempts', String(item.attempt_count)],
  ];

  return <div className="wt-history">
    {!compact && <div className="wt-grid">
      <label>{t('history.status')}<select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}>
        <option value="">{t('history.all')}</option><Choices group="statuses" values={STATUSES} />
      </select></label>
      <label>{t('history.destination')}<select value={dataset} onChange={event => { setDataset(event.target.value); setPage(1); }}>
        <option value="">{t('history.all')}</option>
        {destinations.map(item => <option key={item.id} value={item.dataset_id}>{item.name}</option>)}
      </select></label>
      <label>{t('history.mode')}<select value={mode} onChange={event => { setMode(event.target.value); setPage(1); }}>
        <option value="">{t('history.all')}</option><Choices group="deliveryModes" values={FILTER_MODES} />
      </select></label>
    </div>}
    {failure && <ErrorNotice failure={failure} message={t('errors.history')} onRetry={() => setReload(value => value + 1)} />}
    {loading && <Loading />}
    {!loading && !failure && !deliveries.length && <Empty title={t('history.empty')} help={t('history.emptyHelp')} />}
    {!loading && !failure && <div className="wt-feed">
      {(compact ? deliveries.slice(0, 5) : deliveries).map(item => <article key={item.id}>
        <header>
          <strong>{item.event_name}</strong>
          <span className={`wt-badge ${tone[item.status] || ''}`}>{t(`statuses.${item.status}`, { defaultValue: item.status })}</span>
        </header>
        <dl>
          <div className="wt-event-id"><dt>{t('history.eventId')}</dt><dd><code>{item.event_id}</code></dd></div>
          {fields(item).map(([key, value]) => <div key={key}><dt>{t(`history.${key}`)}</dt><dd>{value}</dd></div>)}
        </dl>
        {!compact && item.receipts.length > 0 && <details><summary>{t('history.receipts')}</summary><ol>
          {item.receipts.map(receipt => <li key={receipt.attempt_number}>
            {t(`statuses.${receipt.status}`, { defaultValue: receipt.status })}
            {receipt.http_status ? ` · ${t('history.http', { status: receipt.http_status })}` : ''}
            {receipt.error_code ? ` · ${t('history.code', { code: receipt.error_code })}` : ''}
            {receipt.error_subcode ? `/${receipt.error_subcode}` : ''}
          </li>)}
        </ol></details>}
        {canRetry && ['configuration_error', 'exhausted'].includes(item.status) &&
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
