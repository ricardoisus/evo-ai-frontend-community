import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Copy, Pause, Play, Plus, Trash2, Workflow, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import { extractError } from '@/utils/apiHelpers';
import {
  automationsApi, type Action, type ActionItem, type Automation, type ExistingFlow, type InboxOption, type Input, type Outcome, type SessionRow,
  type Settings, type Status, type TriggerKind,
} from './automationsApi';
import '@/components/instagram-amh/automation.css';
import './automations.css';

const statusLabels: Record<Status, string> = { draft: 'Rascunho', test: 'Em teste', active: 'Ativa', paused: 'Pausada' };
const triggerLabels: Record<TriggerKind, string> = { ad: 'Veio de anúncio', first_message: 'Primeira mensagem', keyword: 'Palavra-chave' };
const outcomeLabels: Record<string, string> = { qualificado: 'Qualificado', nao_qualificado: 'Não qualificado', humano: 'Passar para humano' };
const defaultOutcomes = Object.keys(outcomeLabels);
// Actions this screen edits; any other type (e.g. the CRA qualification) is kept as it is.
const editedTypes = ['add_labels', 'handoff_human', 'webhook'];
const otherActionLabels: Record<string, string> = { cra_qualified: 'Qualificar na CRA (card e eventos)', move_to_stage: 'Mover card de etapa', handoff_ai: 'Passar ao agente de IA' };
const stateLabels: Record<string, string> = {
  pending: 'Pendente', inflight: 'Enviando', waiting: 'Aguardando resposta', move: 'Repetindo ação', done: 'Concluída', human: 'Com a equipe',
};
const errorText = (error: unknown) => extractError(error).message || 'Não foi possível concluir a operação.';
type Permissions = { create: boolean; update: boolean };

export default function Automations() {
  const { user, isLoading } = useAuth();
  const { can, loading, isReady } = usePermissions();
  if (isLoading || loading || !isReady) return <p role="status">Carregando permissões…</p>;
  if (!['super_admin', 'account_owner', 'administrator', 'admin'].includes(user?.role?.key || '') || !can('automation_rules', 'read')) {
    return <p role="alert">As Automações estão disponíveis para administradores.</p>;
  }
  return <AutomationsScreen permissions={{ create: can('automation_rules', 'create'), update: can('automation_rules', 'update') }} />;
}

function AutomationsScreen({ permissions }: { permissions: Permissions }) {
  const [items, setItems] = useState<Automation[]>([]);
  const [existing, setExisting] = useState<ExistingFlow[]>([]);
  const [inboxes, setInboxes] = useState<InboxOption[]>([]);
  const [selected, setSelected] = useState<Automation | 'new'>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    try {
      const [list, boxes] = await Promise.all([automationsApi.list(), automationsApi.inboxes()]);
      setItems(list.automations);
      setExisting(list.existing);
      setInboxes(boxes);
      setError('');
    } catch (err) { setError(errorText(err)); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  const current = selected && selected !== 'new' ? items.find(item => item.id === selected.id) || selected : selected;
  return <section className="ig-automation ig-automation-overview automations-screen">
    <header className="ig-title">
      <div><h1>Automações</h1><p>Conversas roteirizadas no Typebot, com o CRM no comando. Nada ativa sozinho.</p></div>
    </header>
    {error && <p role="alert" className="ig-alert">{error}</p>}
    {loading && <p role="status">Carregando automações…</p>}
    {!loading && !current && <>
      <div className="automations-head"><h2>Automações</h2>
        {permissions.create && <button className="ig-primary" onClick={() => setSelected('new')}><Plus size={16} /> Nova automação</button>}
      </div>
      <div className="ig-automation-list">
        {items.map(item => <article className="ig-rule-card" key={item.id}>
          <header><Workflow size={18} aria-hidden />
            <span className={`ig-status ${item.status === 'active' ? 'ig-status-active' : ''}`}>{statusLabels[item.status]}</span></header>
          <h2>{item.name}</h2>
          <p>{item.inbox_name || 'Caixa'} · {triggerLabels[item.trigger.kind as TriggerKind] || 'Gatilho pendente'} · prioridade {item.priority}</p>
          <p>{item.stats.open} abertas · {item.stats.done} concluídas · {item.stats.human} com a equipe</p>
          {item.stats.stuck > 0 && <p role="alert" className="automations-warning">{item.stats.stuck} sessão(ões) parada(s) há mais de 10 minutos.</p>}
          {item.overlap.length > 0 && <p role="alert" className="automations-warning">Sobreposição: outra automação ativa na mesma caixa tem a mesma prioridade.</p>}
          <button onClick={() => setSelected(item)}>Abrir <ArrowRight size={15} /></button>
        </article>)}
        {!items.length && <p>Nenhuma automação criada.</p>}
      </div>
      {existing.length > 0 && <><h2>Já em funcionamento (somente leitura)</h2>
        <div className="ig-automation-list automations-readonly">
          {existing.map(flow => <article className="ig-rule-card" key={`${flow.kind}-${flow.inbox_id}`}>
            <header><span className={`ig-status ${flow.enabled ? 'ig-status-active' : ''}`}>{flow.enabled ? 'Ligada' : 'Desligada'}</span></header>
            <h2>{flow.name}</h2><p>{flow.inbox_name}</p>
          </article>)}
        </div></>}
    </>}
    {current && <Editor key={current === 'new' ? 'new' : current.id} automation={current === 'new' ? undefined : current} inboxes={inboxes}
      permissions={permissions} onClose={() => setSelected(undefined)} onChange={async next => { await reload(); setSelected(next); }}
      onDeleted={async () => { await reload(); setSelected(undefined); }} />}
  </section>;
}

function Editor({ automation, inboxes, permissions, onClose, onChange, onDeleted }: {
  automation?: Automation; inboxes: InboxOption[]; permissions: Permissions; onClose: () => void;
  onChange: (next: Automation) => Promise<void>; onDeleted: () => Promise<void>;
}) {
  const [form, setForm] = useState<Input>(() => automation ? {
    name: automation.name, client: automation.client ?? '', inbox_id: automation.inbox_id, trigger: automation.trigger,
    priority: automation.priority, typebot_public_id: automation.typebot_public_id ?? '', actions: automation.actions,
    wait_seconds: automation.wait_seconds, expiry_seconds: automation.expiry_seconds, ai_handoff: automation.ai_handoff,
    test_numbers: automation.test_numbers, settings: automation.settings || {},
  } : { name: '', client: '', inbox_id: '', trigger: { kind: 'ad' }, priority: 100, typebot_public_id: '', actions: {}, wait_seconds: 600,
    expiry_seconds: 86400, ai_handoff: false, test_numbers: [], settings: {} });
  const [newOutcome, setNewOutcome] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const editable = automation ? permissions.update : permissions.create;
  const locked = (field: string) => !editable || Boolean(automation?.locked_fields.includes(field));
  const box = inboxes.find(item => item.id === form.inbox_id);
  useEffect(() => {
    if (!automation) return;
    let live = true;
    void automationsApi.sessions(automation).then(rows => { if (live) setSessions(rows); }).catch(() => undefined);
    return () => { live = false; };
  }, [automation]);
  const set = (change: Input) => setForm(prev => ({ ...prev, ...change }));
  async function run(task: () => Promise<Automation | void>) {
    setBusy(true);
    setError('');
    try {
      const next = await task();
      if (next) await onChange(next);
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void run(() => automationsApi.save(form, automation));
  }
  const [replaceTriage, setReplaceTriage] = useState(false);
  const [resumeTriage, setResumeTriage] = useState(false);
  const triage = automation?.cra_triage;
  const act = (action: Action) => automation && run(() => {
    if (action === 'activate' && triage && replaceTriage) return automationsApi.act(automation, action, { replace_cra_triage: true });
    if (action === 'pause' && triage && resumeTriage) return automationsApi.act(automation, action, { resume_cra_triage: true });
    return automationsApi.act(automation, action);
  });
  const actionsOf = (key: Outcome) => form.actions?.[key] || [];
  const labelsOf = (key: Outcome) => actionsOf(key).find(item => item.type === 'add_labels')?.labels?.join(', ') || '';
  const handoff = (key: Outcome) => actionsOf(key).some(item => item.type === 'handoff_human');
  const webhookOf = (key: Outcome) => actionsOf(key).find(item => item.type === 'webhook');
  const othersOf = (key: Outcome) => actionsOf(key).filter(item => !editedTypes.includes(item.type));
  type OutcomeEdit = { labels?: string; human?: boolean; url?: string; token?: string };
  // Rebuilds one result: its other actions first (unchanged), then the cadastro, the labels and the handoff.
  function setOutcome(key: Outcome, change: OutcomeEdit) {
    const labels = change.labels ?? labelsOf(key);
    const human = change.human ?? handoff(key);
    const url = (change.url ?? webhookOf(key)?.url ?? '').trim();
    const token = (change.token ?? webhookOf(key)?.token ?? '').trim();
    const list: ActionItem[] = [...othersOf(key)];
    if (url) list.push(token ? { type: 'webhook', url, token } : { type: 'webhook', url });
    const names = labels.split(',').map(item => item.trim()).filter(Boolean);
    if (names.length) list.push({ type: 'add_labels', labels: names });
    if (human) list.push({ type: 'handoff_human' });
    set({ actions: { ...form.actions, [key]: list } });
  }
  const outcomeKeys = [...defaultOutcomes, ...Object.keys(form.actions || {}).filter(key => !defaultOutcomes.includes(key))];
  function addOutcome() {
    const key = newOutcome.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '');
    if (key && !outcomeKeys.includes(key)) set({ actions: { ...form.actions, [key]: [] } });
    setNewOutcome('');
  }
  function removeOutcome(key: Outcome) {
    const next = { ...form.actions };
    delete next[key];
    set({ actions: next });
  }
  const conf: Settings = form.settings || {};
  const setConf = (change: Settings) => set({ settings: { ...conf, ...change } });
  const reminders = conf.reminders || [];
  const setReminder = (index: number, change: Partial<{ minutes: number; text: string }>) => setConf({
    reminders: reminders.map((item, i) => i !== index ? item : {
      after_seconds: change.minutes !== undefined ? Math.round(change.minutes * 60) : item.after_seconds, text: change.text ?? item.text,
    }),
  });
  const ai = conf.ai_takeover;
  const setAi = (change: Partial<NonNullable<typeof ai>>) => ai && setConf({ ai_takeover: { ...ai, ...change } });
  function toggleAi(on: boolean) {
    const rest: Settings = { ...conf };
    delete rest.ai_takeover;
    set({ settings: on ? { ...rest, ai_takeover: { closing_text: '', quiet_start: 21, quiet_end: 8 } } : rest });
  }
  const abandon = conf.abandon_webhook;
  // Sem URL o aviso fica desligado: a chave sai das configurações (o servidor exige URL https quando ela existe).
  const setAbandon = (change: Partial<NonNullable<typeof abandon>>) => {
    const next = { ...(abandon || { url: '' }), ...change };
    const rest: Settings = { ...conf };
    delete rest.abandon_webhook;
    set({ settings: next.url.trim() ? { ...rest, abandon_webhook: { ...next, url: next.url.trim() } } : rest });
  };
  const settingsLocked = !editable;
  return <>
    <div className="automations-head">
      <h2>{automation ? automation.name : 'Nova automação'}</h2>
      {automation && <span className={`ig-status ${automation.status === 'active' ? 'ig-status-active' : ''}`}>{statusLabels[automation.status]}</span>}
      <button type="button" onClick={onClose}>Voltar</button>
    </div>
    {error && <p role="alert" className="ig-alert">{error}</p>}
    {automation?.status === 'active' && <p>Automação ativa: para mudar o fluxo ou as ações, duplique, teste a cópia e troque. Nome, cliente, prioridade, números de teste e o comportamento da conversa continuam editáveis.</p>}
    <form className="automations-form" onSubmit={submit}>
      <label>Nome<input value={form.name} disabled={!editable} onChange={e => set({ name: e.target.value })} required /></label>
      <label>Cliente<input value={form.client ?? ''} disabled={!editable} onChange={e => set({ client: e.target.value })} /></label>
      <label>Caixa
        <select value={form.inbox_id} disabled={locked('inbox_id')} onChange={e => set({ inbox_id: e.target.value })} required>
          <option value="">Selecione uma caixa</option>
          {inboxes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {box?.note && <p className="automations-wide">{box.note}</p>}
      <label>Gatilho
        <select value={form.trigger?.kind || 'ad'} disabled={locked('trigger')} onChange={e => set({ trigger: { ...form.trigger, kind: e.target.value as TriggerKind } })}>
          {Object.entries(triggerLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {form.trigger?.kind === 'keyword' && <label>Palavras-chave (separadas por vírgula)
        <input value={(form.trigger.keywords || []).join(', ')} disabled={locked('trigger')}
          onChange={e => set({ trigger: { ...form.trigger, keywords: e.target.value.split(',').map(item => item.trim()).filter(Boolean) } })} />
      </label>}
      <label>Prioridade (menor vence)<input type="number" min={1} value={form.priority} disabled={!editable} onChange={e => set({ priority: Number(e.target.value) })} /></label>
      <label>Fluxo do Typebot (identificador público)
        <input value={form.typebot_public_id ?? ''} disabled={locked('typebot_public_id')} onChange={e => set({ typebot_public_id: e.target.value })} />
      </label>
      <label>Espera após digitar (segundos)
        <input type="number" min={60} value={form.wait_seconds} disabled={locked('wait_seconds')} onChange={e => set({ wait_seconds: Number(e.target.value) })} />
      </label>
      <label>Expiração (segundos{form.expiry_seconds ? `, ${(form.expiry_seconds / 86400).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dia(s)` : ''})
        <input type="number" min={600} value={form.expiry_seconds} disabled={locked('expiry_seconds')} onChange={e => set({ expiry_seconds: Number(e.target.value) })} />
      </label>
      <label><span><input type="checkbox" checked={Boolean(form.ai_handoff)} disabled={locked('ai_handoff')} onChange={e => set({ ai_handoff: e.target.checked })} /> Passar para o agente de IA da caixa, se houver</span></label>
      <label className="automations-wide">Números de teste (um por linha, com DDI)
        <textarea rows={3} value={(form.test_numbers || []).join('\n')} disabled={!editable}
          onChange={e => set({ test_numbers: e.target.value.split('\n').map(item => item.trim()).filter(Boolean) })} />
      </label>
      <fieldset className="automations-wide" disabled={settingsLocked}>
        <legend>Comportamento da conversa</legend>
        <p className="automations-hint">Vazio mantém o padrão: quem digita em vez de tocar vai para a equipe depois da espera.</p>
        <h4>Retomadas quando a pessoa para de responder</h4>
        {reminders.map((item, index) => <div className="automations-row" key={index}>
          <label>Depois de (minutos)<input type="number" min={1} step={1} value={item.after_seconds / 60}
            onChange={e => setReminder(index, { minutes: Number(e.target.value) })} /></label>
          <label className="automations-grow">{ai ? 'Mensagem ({pergunta} e {nome} são preenchidos)' : 'Mensagem (a pergunta atual vem logo depois)'}
            <input value={item.text} onChange={e => setReminder(index, { text: e.target.value })} /></label>
          <button type="button" aria-label="Remover retomada" onClick={() => setConf({ reminders: reminders.filter((_r, i) => i !== index) })}><X size={15} /></button>
        </div>)}
        {reminders.length < 5 && <button type="button" onClick={() => setConf({
          reminders: [...reminders, { after_seconds: (reminders.length ? reminders[reminders.length - 1].after_seconds : 0) + 7200, text: '' }],
        })}><Plus size={15} /> Adicionar retomada</button>}
        <label>Resposta quando a pessoa digita em vez de tocar
          <input value={conf.invalid_reply_text || ''} onChange={e => setConf({ invalid_reply_text: e.target.value })} /></label>
        <label>Tentativas antes de passar à equipe
          <input type="number" min={1} max={10} value={conf.invalid_max ?? 3} onChange={e => setConf({ invalid_max: Number(e.target.value) })} /></label>
        <label>Pedido de atendente (palavras, separadas por vírgula)
          <input value={(conf.human_keywords || []).join(', ')}
            onChange={e => setConf({ human_keywords: e.target.value.split(',').map(item => item.trim()).filter(Boolean) })} /></label>
        <label>Resposta ao passar para a equipe
          <input value={conf.human_reply_text || ''} onChange={e => setConf({ human_reply_text: e.target.value })} /></label>
        <label><span><input type="checkbox" checked={Boolean(conf.new_click_restarts)} onChange={e => setConf({ new_click_restarts: e.target.checked })} /> Novo clique em anúncio reinicia a qualificação (também em conversa antiga, se a equipe não assumiu)</span></label>
        <label><span><input type="checkbox" checked={Boolean(conf.idle_expiry)} onChange={e => setConf({ idle_expiry: e.target.checked })} /> Expiração contada a partir da última resposta</span></label>
      </fieldset>
      {(box?.channel_type === 'Channel::Whatsapp' || ai) && <fieldset className="automations-wide" disabled={settingsLocked}>
        <legend>IA na retomada</legend>
        <label><span><input type="checkbox" checked={Boolean(ai)} onChange={e => toggleAi(e.target.checked)} /> Quem não termina pelos botões passa a conversar com a IA</span></label>
        {ai && <>
          <p className="automations-hint">As retomadas acima saem como texto, sem botões, contadas da última mensagem da pessoa. A última é a despedida e sai uma vez só. Só vale para conversas iniciadas depois de ligar.</p>
          <label className="automations-grow">Mensagem de encerramento
            <textarea rows={2} required maxLength={1024} value={ai.closing_text} onChange={e => setAi({ closing_text: e.target.value })} /></label>
          <label className="automations-grow">Informações e instruções para a IA (opcional)
            <textarea rows={4} maxLength={2000} value={ai.instructions || ''} onChange={e => setAi({ instructions: e.target.value })} /></label>
          <label>Silêncio a partir de (hora de Brasília)
            <input type="number" min={0} max={23} value={ai.quiet_start ?? 21} onChange={e => setAi({ quiet_start: Number(e.target.value) })} /></label>
          <label>Volta a enviar às
            <input type="number" min={0} max={23} value={ai.quiet_end ?? 8} onChange={e => setAi({ quiet_end: Number(e.target.value) })} /></label>
          <p className="automations-hint">A primeira retomada sai a qualquer hora.</p>
        </>}
      </fieldset>}
      <fieldset className="automations-wide" disabled={settingsLocked}>
        <legend>Aviso de lead que não concluiu</legend>
        <p className="automations-hint">Envia um aviso (uma vez por conversa) quando a pessoa para de responder depois das retomadas, mostra confusão (áudio ou figurinha no lugar da resposta, "não estou entendendo") ou o fluxo termina por respostas inválidas. Quem recebe decide o que fazer, por exemplo marcar como desqualificado. Nada é enviado ao lead. Vazio = desligado.</p>
        <label className="automations-grow">Enviar aviso para (URL https do webhook)
          <input type="url" placeholder="https://…" value={abandon?.url || ''} onChange={e => setAbandon({ url: e.target.value })} /></label>
        <label>Token do webhook (opcional)
          <input value={abandon?.token || ''} disabled={!abandon} onChange={e => setAbandon({ token: e.target.value })} /></label>
        <label>Avisar depois de (horas sem resposta, contadas da última resposta)
          <input type="number" min={0.5} step={0.5} disabled={!abandon} value={(abandon?.after_seconds ?? 43200) / 3600}
            onChange={e => setAbandon({ after_seconds: Math.round(Number(e.target.value) * 3600) })} /></label>
        <label>Sinais de confusão que avisam na hora (1 a 10)
          <input type="number" min={1} max={10} disabled={!abandon} value={abandon?.signals_limit ?? 3}
            onChange={e => setAbandon({ signals_limit: Number(e.target.value) })} /></label>
      </fieldset>
      {outcomeKeys.map(key => <fieldset className="automations-wide" key={key} disabled={locked('actions')}>
        <legend>Quando o resultado for: {outcomeLabels[key] || key} <code>#crm resultado={key}</code>
          {!defaultOutcomes.includes(key) && <button type="button" aria-label={`Remover resultado ${key}`} onClick={() => removeOutcome(key)}><X size={14} /></button>}
        </legend>
        {othersOf(key).length > 0 && <p className="automations-hint">Também: {othersOf(key).map(item => otherActionLabels[item.type] || item.type).join(', ')}</p>}
        <label className="automations-grow">Enviar cadastro para (URL https do webhook)
          <input type="url" placeholder="https://…" value={webhookOf(key)?.url || ''} onChange={e => setOutcome(key, { url: e.target.value })} /></label>
        <label>Token do webhook (opcional)
          <input value={webhookOf(key)?.token || ''} onChange={e => setOutcome(key, { token: e.target.value })} /></label>
        <label>Etiquetas (separadas por vírgula)<input value={labelsOf(key)} onChange={e => setOutcome(key, { labels: e.target.value })} /></label>
        <label><span><input type="checkbox" checked={handoff(key)} onChange={e => setOutcome(key, { human: e.target.checked })} /> Entregar à equipe</span></label>
      </fieldset>)}
      {!locked('actions') && <div className="automations-wide automations-row">
        <label className="automations-grow">Outro resultado do fluxo (o nome usado em <code>#crm resultado=…</code>)
          <input value={newOutcome} onChange={e => setNewOutcome(e.target.value)} placeholder="cadastro" /></label>
        <button type="button" onClick={addOutcome} disabled={!newOutcome.trim()}><Plus size={15} /> Adicionar resultado</button>
      </div>}
      {editable && <div className="automations-wide automations-actions">
        <button className="ig-primary" type="submit" disabled={busy}>Salvar</button>
      </div>}
    </form>
    {automation && permissions.update && triage && automation.status !== 'active' && !triage.entries_paused && <label className="automations-wide">
      <span><input type="checkbox" checked={replaceTriage} onChange={e => setReplaceTriage(e.target.checked)} /> Substitui a triagem fixa da CRA (pausa novas entradas dela; as conversas em andamento terminam nela)</span></label>}
    {automation && permissions.update && triage && ['active', 'test'].includes(automation.status) && triage.entries_paused && <label className="automations-wide">
      <span><input type="checkbox" checked={resumeTriage} onChange={e => setResumeTriage(e.target.checked)} /> Religar a triagem fixa da CRA ao pausar</span></label>}
    {automation && permissions.update && <div className="automations-actions">
      {automation.status !== 'active' && <button disabled={busy} onClick={() => void act('activate')}><Play size={15} /> Ativar</button>}
      {['draft', 'paused'].includes(automation.status) && <button disabled={busy} onClick={() => void act('test')}>Testar</button>}
      {['active', 'test'].includes(automation.status) && <button disabled={busy} onClick={() => void act('pause')}><Pause size={15} /> Pausar</button>}
      {permissions.create && <button disabled={busy} onClick={() => void act('duplicate')}><Copy size={15} /> Duplicar</button>}
      {automation.status === 'draft' && <button disabled={busy} onClick={() => void run(async () => { await automationsApi.remove(automation); await onDeleted(); })}><Trash2 size={15} /> Excluir</button>}
    </div>}
    {automation && <div className="automations-history">
      <h3>Histórico recente</h3>
      {!sessions.length && <p>Nenhuma conversa passou por esta automação.</p>}
      {sessions.length > 0 && <table>
        <thead><tr><th>Conversa</th><th>Situação</th><th>Resultado</th><th>Digitou</th><th>Início</th></tr></thead>
        <tbody>{sessions.map(row => <tr key={row.id}>
          <td>{row.conversation_id.slice(0, 8)}</td><td>{stateLabels[row.state] || row.state}</td><td>{row.result || '—'}</td>
          <td>{row.typed ? 'Sim' : 'Não'}</td><td>{new Date(row.created_at).toLocaleString('pt-BR')}</td>
        </tr>)}</tbody>
      </table>}
    </div>}
  </>;
}
