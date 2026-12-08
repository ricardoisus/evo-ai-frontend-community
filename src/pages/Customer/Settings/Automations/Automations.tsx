import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Copy, Pause, Play, Plus, Trash2, Workflow } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import { extractError } from '@/utils/apiHelpers';
import {
  automationsApi, type Action, type ActionItem, type Automation, type ExistingFlow, type InboxOption, type Input, type Outcome, type SessionRow,
  type Status, type TriggerKind,
} from './automationsApi';
import '@/components/instagram-amh/automation.css';
import './automations.css';

const statusLabels: Record<Status, string> = { draft: 'Rascunho', test: 'Em teste', active: 'Ativa', paused: 'Pausada' };
const triggerLabels: Record<TriggerKind, string> = { ad: 'Veio de anúncio', first_message: 'Primeira mensagem', keyword: 'Palavra-chave' };
const outcomes: Array<{ key: Outcome; label: string }> = [
  { key: 'qualificado', label: 'Qualificado' }, { key: 'nao_qualificado', label: 'Não qualificado' }, { key: 'humano', label: 'Passar para humano' },
];
const stateLabels: Record<string, string> = { pending: 'Pendente', inflight: 'Enviando', waiting: 'Aguardando resposta', done: 'Concluída', human: 'Com a equipe' };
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
    test_numbers: automation.test_numbers,
  } : { name: '', client: '', inbox_id: '', trigger: { kind: 'ad' }, priority: 100, typebot_public_id: '', actions: {}, wait_seconds: 600,
    expiry_seconds: 86400, ai_handoff: false, test_numbers: [] });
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
  const labelsOf = (key: Outcome) => (form.actions?.[key] || []).find(item => item.type === 'add_labels')?.labels?.join(', ') || '';
  const handoff = (key: Outcome) => (form.actions?.[key] || []).some(item => item.type === 'handoff_human');
  function setOutcome(key: Outcome, labels: string, human: boolean) {
    const list: ActionItem[] = [];
    const names = labels.split(',').map(item => item.trim()).filter(Boolean);
    if (names.length) list.push({ type: 'add_labels', labels: names });
    if (human) list.push({ type: 'handoff_human' });
    set({ actions: { ...form.actions, [key]: list } });
  }
  return <>
    <div className="automations-head">
      <h2>{automation ? automation.name : 'Nova automação'}</h2>
      {automation && <span className={`ig-status ${automation.status === 'active' ? 'ig-status-active' : ''}`}>{statusLabels[automation.status]}</span>}
      <button type="button" onClick={onClose}>Voltar</button>
    </div>
    {error && <p role="alert" className="ig-alert">{error}</p>}
    {automation?.status === 'active' && <p>Automação ativa: para mudar o comportamento, duplique, teste a cópia e troque. Só nome, cliente, prioridade e números de teste são editáveis.</p>}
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
      <label>Expiração (segundos)
        <input type="number" min={600} value={form.expiry_seconds} disabled={locked('expiry_seconds')} onChange={e => set({ expiry_seconds: Number(e.target.value) })} />
      </label>
      <label><span><input type="checkbox" checked={Boolean(form.ai_handoff)} disabled={locked('ai_handoff')} onChange={e => set({ ai_handoff: e.target.checked })} /> Passar para o agente de IA da caixa, se houver</span></label>
      <label className="automations-wide">Números de teste (um por linha, com DDI)
        <textarea rows={3} value={(form.test_numbers || []).join('\n')} disabled={!editable}
          onChange={e => set({ test_numbers: e.target.value.split('\n').map(item => item.trim()).filter(Boolean) })} />
      </label>
      {outcomes.map(({ key, label }) => <fieldset className="automations-wide" key={key} disabled={locked('actions')}>
        <legend>Quando o resultado for: {label}</legend>
        <label>Etiquetas (separadas por vírgula)<input value={labelsOf(key)} onChange={e => setOutcome(key, e.target.value, handoff(key))} /></label>
        <label><span><input type="checkbox" checked={handoff(key)} onChange={e => setOutcome(key, labelsOf(key), e.target.checked)} /> Entregar à equipe</span></label>
      </fieldset>)}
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
