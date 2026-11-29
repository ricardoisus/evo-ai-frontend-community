import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@evoapi/design-system';
import { pipelinesService } from '@/services/pipelines/pipelinesService';
import { trackingApi, type Destination, type Draft, type Rule, type RuntimeMode } from './trackingApi';
import { Choices, ConfirmButton, ErrorNotice, SectionHeader } from './shared';
import { toFailure, type Failure } from './failure';
import { EVENTS, FREQUENCIES, MESSAGE_TYPES, OPERATORS, ORIGINS, RULE_MODES, TRIGGERS } from './options';
import { hasUnpublishedChanges } from './ruleState';

type Option = { id: string; name: string };
const isStandard = (name?: string) => EVENTS.some(event => event === name);
const FILTER_LABELS: Record<string, string> = {
  origin: 'origin', message_type: 'messageType', pipeline_id: 'pipeline', stage_id: 'stage', from_stage_id: 'fromStage',
};

export function RuleEditor({ inbox, rule, destinations, runtime, permissions, onClose, onSave, onReload, onCreateDestination, onDirtyChange }: {
  inbox: string; rule?: Rule; destinations: Destination[]; runtime: RuntimeMode;
  permissions: { create: boolean; update: boolean };
  onClose: () => void; onSave: (rule: Rule) => void; onReload: () => void; onCreateDestination: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useTranslation('whatsappTracking');
  const [name, setName] = useState(rule?.name || '');
  const [draft, setDraft] = useState<Draft>(rule?.draft || { trigger: 'message_received', frequency: 'occurrence', mode: 'test' });
  const [pipelines, setPipelines] = useState<Option[]>([]);
  const [stages, setStages] = useState<Option[]>([]);
  const [failure, setFailure] = useState<Failure>();
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [customEvent, setCustomEvent] = useState(() => Boolean(rule?.draft.event_name) && !isStandard(rule?.draft.event_name));
  const editable = rule ? permissions.update : permissions.create;
  const pipelineId = draft.filters?.pipeline_id;
  const stageTrigger = draft.trigger === 'stage_entered';
  const chosen = destinations.find(item => item.id === draft.destination_id);

  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!stageTrigger) return;
    let live = true;
    void pipelinesService.getPipelines({ per_page: 100 }).then(({ data }) => {
      if (live) setPipelines(data.map(({ id, name }) => ({ id, name })));
    }).catch(error => { if (live) setFailure(toFailure(error)); });
    return () => { live = false; };
  }, [stageTrigger]);
  useEffect(() => {
    let live = true;
    setStages([]);
    if (pipelineId) void pipelinesService.getPipelineStages(pipelineId).then(({ data }) => {
      if (live) setStages(data);
    }).catch(error => { if (live) setFailure(toFailure(error)); });
    return () => { live = false; };
  }, [pipelineId]);

  function change(change: Partial<Draft>) {
    setDraft(prev => ({ ...prev, ...change }));
    setDirty(true);
  }
  function changeFilter(key: string, value: string) {
    const filters = { ...draft.filters };
    if (key === 'pipeline_id') {
      delete filters.stage_id;
      delete filters.from_stage_id;
    }
    if (value) filters[key] = value;
    else delete filters[key];
    change({ filters });
  }
  async function run(action: () => Promise<Rule>, done: string) {
    setBusy(true);
    setFailure(undefined);
    try {
      const saved = await action();
      onDirtyChange(false);
      setDirty(false);
      onSave(saved);
      toast.success(done);
    } catch (error) { setFailure(toFailure(error)); }
    finally { setBusy(false); }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = Object.fromEntries(Object.entries(draft).filter(([, value]) => value !== '' && value !== undefined)) as Draft;
    void run(() => trackingApi.saveRule(inbox, { name, draft: clean }, rule), t('rules.saved'));
  }
  const publishReasons = !rule ? [] : dirty ? [t('rules.saveFirst')] : rule.publish_problems;

  return <div className="wt-panel">
    <SectionHeader title={rule ? rule.name : t('rules.new')} action={<Button variant="ghost" onClick={onClose}>{t('back')}</Button>} />
    {rule && !dirty && hasUnpublishedChanges(rule) && <p><span className="wt-badge wt-badge-warn">{t('rules.unpublished')}</span></p>}
    {failure && <ErrorNotice failure={failure} onRetry={failure.kind === 'conflict' ? onReload : undefined} retryLabel={t('rules.reload')} />}
    <form onSubmit={save}>
      <fieldset className="wt-grid" disabled={!editable || busy}>
        <label>{t('rules.name')}<input maxLength={120} value={name} onChange={event => { setName(event.target.value); setDirty(true); }} /></label>
        <label>{t('rules.trigger')}<select value={draft.trigger || ''} onChange={event => change({
          trigger: event.target.value, filters: draft.filters?.origin ? { origin: draft.filters.origin } : {}, text: undefined,
        })}>{!draft.trigger && <option value="">{t('rules.choose')}</option>}<Choices group="triggers" values={TRIGGERS} /></select></label>
        <label>{t('rules.frequency')}<select value={draft.frequency || ''} onChange={event => change({ frequency: event.target.value })}>
          {!draft.frequency && <option value="">{t('rules.choose')}</option>}<Choices group="frequencies" values={FREQUENCIES} />
        </select></label>
        <label>{t('rules.mode')}<select value={draft.mode || ''} onChange={event => change({ mode: event.target.value })}>
          {!draft.mode && <option value="">{t('rules.choose')}</option>}<Choices group="ruleModes" values={RULE_MODES} />
        </select></label>
        <label>{t('rules.event')}<select value={customEvent ? 'custom' : draft.event_name || ''} onChange={event => {
          const custom = event.target.value === 'custom';
          setCustomEvent(custom);
          change({ event_name: custom ? '' : event.target.value });
        }}>
          <option value="">{t('rules.choose')}</option>
          {EVENTS.map(name => <option key={name} value={name}>{name}</option>)}
          <option value="custom">{t('rules.customEvent')}</option>
        </select></label>
        {customEvent && <label>{t('rules.customEventName')}<input maxLength={50} value={draft.event_name || ''}
          onChange={event => change({ event_name: event.target.value })} /></label>}
        <div>
          <label>{t('rules.destination')}<select aria-describedby={chosen ? 'wt-destination-channel' : undefined}
            value={draft.destination_id || ''} onChange={event => change({ destination_id: event.target.value })}>
            <option value="">{t('rules.selectDestination')}</option>
            {destinations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          {chosen && <small id="wt-destination-channel">{t(`channels.${chosen.channel || 'unknown'}`)}</small>}
        </div>
        <label>{t('rules.origin')}<select value={draft.filters?.origin || ''} onChange={event => changeFilter('origin', event.target.value)}>
          <option value="">{t('rules.anyOrigin')}</option><Choices group="origins" values={ORIGINS} />
        </select></label>
        {stageTrigger ? <>
          <label>{t('rules.pipeline')}<select value={pipelineId || ''} onChange={event => changeFilter('pipeline_id', event.target.value)}>
            <option value="">{t('rules.selectPipeline')}</option>{pipelines.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label>{t('rules.stage')}<select value={draft.filters?.stage_id || ''} onChange={event => changeFilter('stage_id', event.target.value)}>
            <option value="">{t('rules.selectStage')}</option>{stages.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label>{t('rules.fromStage')}<select value={draft.filters?.from_stage_id || ''} onChange={event => changeFilter('from_stage_id', event.target.value)}>
            <option value="">{t('rules.anyFromStage')}</option>{stages.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
        </> : <>
          <label>{t('rules.messageType')}<select value={draft.filters?.message_type || ''} onChange={event => changeFilter('message_type', event.target.value)}>
            <option value="">{t('rules.anyMessageType')}</option><Choices group="messageTypes" values={MESSAGE_TYPES} />
          </select></label>
          <label>{t('rules.textCondition')}<select value={draft.text?.operator || ''} onChange={event => change({
            text: event.target.value ? { operator: event.target.value, value: draft.text?.value || '' } : undefined,
          })}><option value="">{t('rules.noTextCondition')}</option><Choices group="operators" values={OPERATORS} /></select></label>
          {draft.text && <label>{t('rules.textValue')}<input maxLength={500} required value={draft.text.value} onChange={event => {
            if (draft.text) change({ text: { ...draft.text, value: event.target.value } });
          }} /></label>}
        </>}
      </fieldset>
      {!destinations.length && <div className="wt-note">
        <p>{t('rules.noDestination')}</p>
        {permissions.create && <Button type="button" variant="outline" size="sm" onClick={onCreateDestination}>{t('rules.createDestination')}</Button>}
      </div>}
      {draft.mode === 'production' && runtime !== 'production' && <p className="wt-note">{t('rules.productionWhileNotLive')}</p>}
      {draft.mode === 'test' && runtime === 'production' && <p className="wt-note">{t('rules.observationWhileLive')}</p>}
      <div className="wt-actions">
        {editable && <Button disabled={busy} type="submit">{t('rules.save')}</Button>}
        {rule && permissions.update && <ConfirmButton label={t('rules.publish')} title={t('rules.publishTitle')} body={t('rules.publishBody')}
          confirm={t('rules.publishConfirm')} disabled={busy || publishReasons.length > 0}
          onConfirm={() => void run(() => trackingApi.action(inbox, rule, 'publish'), t('rules.published'))} />}
        {rule?.active && permissions.update && <ConfirmButton label={t('rules.pause')} title={t('rules.pauseTitle')} body={t('rules.pauseBody')}
          confirm={t('rules.pauseConfirm')} disabled={busy}
          onConfirm={() => void run(() => trackingApi.action(inbox, rule, 'pause'), t('rules.pausedDone'))} />}
      </div>
      {permissions.update && publishReasons.length > 0 && <ul className="wt-reasons">
        {publishReasons.map(reason => <li key={reason}>{reason}</li>)}
      </ul>}
    </form>
    {rule && <Simulation key={rule.lock_version} inbox={inbox} rule={rule} stages={stages} dirty={dirty} />}
  </div>;
}

function Simulation({ inbox, rule, stages, dirty }: { inbox: string; rule: Rule; stages: Option[]; dirty: boolean }) {
  const { t } = useTranslation('whatsappTracking');
  // Starts from what the rule asks for; the operator changes what the example should test.
  const [example, setExample] = useState<Record<string, string>>(() => Object.fromEntries(
    ['origin', 'message_type', 'stage_id', 'from_stage_id'].flatMap(key => {
      const value = rule.draft.filters?.[key];
      return value ? [[key, value]] : [];
    })));
  const [result, setResult] = useState('');
  const [failed, setFailed] = useState<string[]>([]);
  const [failure, setFailure] = useState<Failure>();
  const [busy, setBusy] = useState(false);
  const stageTrigger = rule.draft.trigger === 'stage_entered';
  const set = (key: string, value: string) => {
    setExample(prev => ({ ...prev, [key]: value }));
    setResult('');
  };
  async function simulate() {
    setBusy(true);
    setFailure(undefined);
    const facts = Object.fromEntries(Object.entries(example).filter(([, value]) => value));
    const pipeline: Record<string, string> = {};
    if (stageTrigger && rule.draft.filters?.pipeline_id) pipeline.pipeline_id = rule.draft.filters.pipeline_id;
    try {
      const output = await trackingApi.simulate(inbox, rule, { ...pipeline, ...facts, confirmed: true });
      setResult(output.result);
      setFailed(output.failed_filters || []);
    } catch (error) { setFailure(toFailure(error)); }
    finally { setBusy(false); }
  }
  return <div className="wt-simulation">
    <h3>{t('simulation.title')}</h3>
    <p>{t('simulation.help')}</p>
    <div className="wt-grid">
      <label>{t('simulation.origin')}<select value={example.origin || ''} onChange={event => set('origin', event.target.value)}>
        <option value="">{t('simulation.unknownOrigin')}</option><Choices group="origins" values={ORIGINS} />
      </select></label>
      {stageTrigger ? <>
        <label>{t('simulation.stage')}<select value={example.stage_id || ''} onChange={event => set('stage_id', event.target.value)}>
          <option value="">{t('simulation.unknownOrigin')}</option>{stages.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <label>{t('simulation.fromStage')}<select value={example.from_stage_id || ''} onChange={event => set('from_stage_id', event.target.value)}>
          <option value="">{t('simulation.unknownOrigin')}</option>{stages.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
      </> : <label>{t('simulation.messageType')}<select value={example.message_type || ''} onChange={event => set('message_type', event.target.value)}>
        <option value="">{t('simulation.unknownOrigin')}</option><Choices group="messageTypes" values={MESSAGE_TYPES} />
      </select></label>}
    </div>
    {!stageTrigger && <label className="wt-wide">{t('simulation.text')}
      <textarea maxLength={1000} rows={2} value={example.text || ''} onChange={event => set('text', event.target.value)} />
    </label>}
    <Button type="button" variant="outline" disabled={busy || dirty} onClick={() => void simulate()}>{t('simulation.run')}</Button>
    {dirty && <p>{t('simulation.saveFirst')}</p>}
    {failure && <ErrorNotice failure={failure} />}
    {result && <p role="status" className={`wt-note ${result === 'matched' ? 'wt-note-ok' : ''}`}>
      {t(`results.${result}`, { defaultValue: result })}
      {failed.length > 0 && <span>{t('simulation.failed', {
        filters: failed.map(key => FILTER_LABELS[key] ? t(`rules.${FILTER_LABELS[key]}`) : t('inbox')).join(', '),
      })}</span>}
    </p>}
  </div>;
}
