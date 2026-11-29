import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowRight, History, Plus, Radio, Settings2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@evoapi/design-system';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import { useUnsavedNavigationGuard } from '@/components/instagram-amh/useUnsavedNavigationGuard';
import { trackingApi, type Destination, type Inbox, type Rule, type RuntimeMode } from './trackingApi';
import { DeliveryHistory } from './DeliveryHistory';
import { DestinationEditor } from './DestinationEditor';
import { RuleEditor } from './RuleEditor';
import { Empty, ErrorNotice, Loading, SectionHeader } from './shared';
import { formatDate } from './format';
import { toFailure, type Failure } from './failure';
import { hasUnpublishedChanges } from './ruleState';
import './tracking.css';

const tabs = [
  { id: 'overview', icon: Activity }, { id: 'rules', icon: Settings2 },
  { id: 'destinations', icon: Radio }, { id: 'history', icon: History },
] as const;
type Tab = typeof tabs[number]['id'];
type Permissions = { create: boolean; update: boolean };

export default function WhatsappTracking() {
  const { user, isLoading } = useAuth();
  const { can, loading, isReady } = usePermissions();
  const { t } = useTranslation('whatsappTracking');
  if (isLoading || loading || !isReady) return <p role="status">{t('loadingPermissions')}</p>;
  if (!['super_admin', 'account_owner', 'administrator', 'admin'].includes(user?.role?.key || '') || !can('automation_rules', 'read')) {
    return <p role="alert">{t('adminOnly')}</p>;
  }
  return <TrackingScreen permissions={{ create: can('automation_rules', 'create'), update: can('automation_rules', 'update') }} />;
}

function TrackingScreen({ permissions }: { permissions: Permissions }) {
  const { t } = useTranslation('whatsappTracking');
  const [inboxes, setInboxes] = useState<Inbox[]>();
  const [inboxId, setInboxId] = useState('');
  const [failure, setFailure] = useState<Failure>();
  const [dirty, setDirty] = useState(false);
  const discardMessage = t('rules.discard');
  useUnsavedNavigationGuard(dirty, discardMessage);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const mayDiscard = () => {
    if (dirty && !window.confirm(discardMessage)) return false;
    setDirty(false);
    return true;
  };
  const load = useCallback(() => {
    setFailure(undefined);
    trackingApi.inboxes().then(items => {
      setInboxes(items);
      if (items.length === 1) setInboxId(items[0].id);
    }).catch(error => setFailure(toFailure(error)));
  }, []);
  useEffect(load, [load]);
  return <section className="wt-page">
    <header>
      <h1>{t('title')}</h1>
      <p>{t('subtitle')}</p>
    </header>
    {failure && <ErrorNotice failure={failure} message={t('errors.load')} onRetry={load} />}
    {!failure && !inboxes && <Loading />}
    {inboxes && !inboxes.length && <Empty title={t('noInbox')} />}
    {Boolean(inboxes?.length) && <label className="wt-inbox">{t('inbox')}
      <select value={inboxId} onChange={event => { const next = event.target.value; if (mayDiscard()) setInboxId(next); }}>
        <option value="">{t('selectInbox')}</option>
        {inboxes?.map(box => <option key={box.id} value={box.id}>{box.name}{box.instance_name ? ` · ${box.instance_name}` : ''}</option>)}
      </select>
    </label>}
    {inboxId && <InboxTracking key={inboxId} inbox={inboxId} permissions={permissions}
      onDirtyChange={setDirty} mayDiscard={mayDiscard} />}
  </section>;
}

function InboxTracking({ inbox, permissions, onDirtyChange, mayDiscard }: {
  inbox: string; permissions: Permissions; onDirtyChange: (dirty: boolean) => void; mayDiscard: () => boolean;
}) {
  const { t, i18n } = useTranslation('whatsappTracking');
  const [tab, setTab] = useState<Tab>('overview');
  const [rules, setRules] = useState<Rule[]>([]);
  const [runtime, setRuntime] = useState<RuntimeMode>('disabled');
  const [lastMatch, setLastMatch] = useState<string | null>();
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [rule, setRule] = useState<Rule | 'new'>();
  const [destination, setDestination] = useState<Destination | 'new'>();
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failure, setFailure] = useState<Failure>();
  useEffect(() => {
    let live = true;
    setFailure(undefined);
    void Promise.all([trackingApi.rules(inbox), trackingApi.destinations(inbox)]).then(([rules, destinations]) => {
      if (!live) return;
      setRules(rules.data);
      setRuntime(rules.meta.runtime_mode);
      setLastMatch(rules.meta.last_match_at);
      setDestinations(destinations);
      setLoaded(true);
    }).catch(error => { if (live) setFailure(toFailure(error)); });
    return () => { live = false; };
  }, [inbox, reload]);
  function open(next: Tab) {
    if (!mayDiscard()) return false;
    setTab(next);
    setRule(undefined);
    setDestination(undefined);
    return true;
  }
  const refresh = () => setReload(value => value + 1);
  const ruleEvents = rules.flatMap(item => [item.draft.event_name, item.published?.event_name]).filter(Boolean) as string[];
  const configured = destinations.filter(item => item.credential_configured).length;

  const loadError = failure && <ErrorNotice failure={failure} message={t('errors.load')} onRetry={refresh} />;
  if (!loaded) return loadError || <Loading />;

  const newRule = permissions.create && <Button onClick={() => setRule('new')}><Plus size={16} aria-hidden /> {t('rules.new')}</Button>;
  const newDestination = permissions.create &&
    <Button onClick={() => setDestination('new')}><Plus size={16} aria-hidden /> {t('destinations.new')}</Button>;
  return <>
    {loadError}
    <nav className="wt-nav" aria-label={t('sections')}>
      {tabs.map(({ id, icon: Icon }) => <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => open(id)}>
        <Icon size={16} aria-hidden />{t(`tabs.${id}`)}
      </button>)}
    </nav>
    <p className={`wt-runtime wt-runtime-${runtime}`}>{t(`runtime.${runtime}`)}</p>
    {tab === 'overview' && <>
      <div className="wt-metrics">
        <div><strong>{rules.length}</strong><span>{t('metrics.rules', { count: rules.length })}</span></div>
        <div><strong>{rules.filter(item => item.active).length}</strong>
          <span>{t('metrics.active', { count: rules.filter(item => item.active).length })}</span></div>
        <div><strong>{configured}</strong><span>{t('metrics.destinations', { count: configured })}</span></div>
        {lastMatch !== undefined && <div className="wt-metric-wide">
          <strong>{lastMatch ? formatDate(lastMatch, i18n.language) : t('metrics.never')}</strong><span>{t('metrics.lastMatch')}</span>
        </div>}
      </div>
      <div className="wt-panel">
        <SectionHeader title={t('latest')}
          action={<Button variant="outline" size="sm" onClick={() => open('history')}>{t('history.seeAll')}</Button>} />
        <DeliveryHistory inbox={inbox} destinations={destinations} compact />
      </div>
    </>}
    {tab === 'rules' && (rule
      ? <RuleEditor key={typeof rule === 'string' ? rule : rule.id} inbox={inbox} rule={rule === 'new' ? undefined : rule}
          destinations={destinations} runtime={runtime} permissions={permissions}
          onDirtyChange={onDirtyChange} onClose={() => { if (mayDiscard()) setRule(undefined); }}
          onSave={saved => { setRule(saved); refresh(); }}
          onReload={() => { onDirtyChange(false); setRule(undefined); refresh(); }}
          onCreateDestination={() => { if (open('destinations')) setDestination('new'); }} />
      : <>
        <SectionHeader title={t('rules.title')} action={rules.length > 0 && newRule} />
        {!rules.length && <Empty title={t('rules.empty')} action={newRule} />}
        <div className="wt-cards">
          {rules.map(item => <article className="wt-panel" key={item.id}>
            <div className="wt-badges">
              <span className={`wt-badge ${item.active ? 'wt-badge-on' : ''}`}>
                {t(item.active ? 'rules.active' : item.published ? 'rules.paused' : 'rules.draft')}
              </span>
              {hasUnpublishedChanges(item) && <span className="wt-badge wt-badge-warn">{t('rules.unpublished')}</span>}
            </div>
            <h3>{item.name}</h3>
            <p>{item.draft.trigger ? t(`triggers.${item.draft.trigger}`) : t('rules.noTrigger')} · {item.draft.event_name || t('rules.noEvent')}</p>
            <Button variant="outline" aria-label={t('rules.openNamed', { name: item.name })} onClick={() => setRule(item)}>
              {t('rules.open')} <ArrowRight size={15} aria-hidden />
            </Button>
          </article>)}
        </div>
      </>)}
    {tab === 'destinations' && (destination
      ? <DestinationEditor key={typeof destination === 'string' ? destination : destination.id} inbox={inbox}
          destination={destination === 'new' ? undefined : destination} onDirtyChange={onDirtyChange}
          onClose={() => { if (mayDiscard()) setDestination(undefined); }}
          onSave={() => { onDirtyChange(false); setDestination(undefined); refresh(); }} />
      : <>
        <SectionHeader title={t('destinations.title')} action={destinations.length > 0 && newDestination} />
        {!destinations.length && <Empty title={t('destinations.empty')} action={newDestination} />}
        <div className="wt-cards">
          {destinations.map(item => <article className="wt-panel" key={item.id}>
            <div className="wt-badges">
              <span className={`wt-badge ${item.credential_configured ? 'wt-badge-on' : 'wt-badge-warn'}`}>
                {t(item.credential_configured ? 'destinations.configured' : 'destinations.pending')}
              </span>
            </div>
            <h3>{item.name}</h3>
            <p>{t(`channels.${item.channel || 'unknown'}`)}<br />{t('destinations.dataset', { id: item.dataset_id })}</p>
            {!item.credential_configured && <p className="wt-hint">{t('destinations.pendingHelp')}</p>}
            {permissions.update && <Button variant="outline" aria-label={t('destinations.editNamed', { name: item.name })}
              onClick={() => setDestination(item)}>
              {t('destinations.edit')} <ArrowRight size={15} aria-hidden />
            </Button>}
          </article>)}
        </div>
      </>)}
    {tab === 'history' && <>
      <SectionHeader title={t('history.title')} />
      <DeliveryHistory inbox={inbox} destinations={destinations} events={ruleEvents} canRetry={permissions.update} />
    </>}
  </>;
}
