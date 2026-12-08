import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@evoapi/design-system';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import { craQualificationApi, type QualificationInbox, type Settings, type TextKey, type Texts } from './craQualificationApi';

const ADMIN_ROLES = ['super_admin', 'account_owner', 'administrator', 'admin'];
const FIELDS: { key: TextKey; label: string; help: string; rows: number }[] = [
  { key: 'welcome', label: 'Boas-vindas', help: 'Primeira mensagem enviada quando o lead chega por anúncio.', rows: 5 },
  { key: 'profile', label: 'Pergunta de perfil', help: 'Acompanha a lista de opções (militar, pensionista, aposentado...).', rows: 2 },
  { key: 'military_status', label: 'Pergunta: reserva ou reforma', help: 'Só para militares inativos.', rows: 2 },
  { key: 'diagnosis', label: 'Pergunta de diagnóstico', help: 'Acompanha os botões Sim, com documento / Sim, sem documento / Sem diagnóstico.', rows: 2 },
  { key: 'closing', label: 'Mensagem final', help: 'Enviada ao concluir; a equipe assume a conversa.', rows: 4 },
];
const STATE_LABELS: Record<string, string> = {
  pending: 'Aguardando envio', inflight: 'Enviando', waiting: 'Aguardando resposta do lead', move: 'Movendo o negócio',
  done: 'Concluído', human: 'Passou para atendimento humano',
};

export default function CraQualification() {
  const { user, isLoading } = useAuth();
  const { can, loading, isReady } = usePermissions();
  const { t } = useTranslation('whatsappTracking');
  if (isLoading || loading || !isReady) return <p role="status">{t('loadingPermissions')}</p>;
  if (!ADMIN_ROLES.includes(user?.role?.key || '') || !can('automation_rules', 'read')) return <p role="alert">{t('adminOnly')}</p>;
  return <Screen canUpdate={can('automation_rules', 'update')} />;
}

function Screen({ canUpdate }: { canUpdate: boolean }) {
  const [inboxes, setInboxes] = useState<QualificationInbox[]>();
  const [inboxId, setInboxId] = useState('');
  const [settings, setSettings] = useState<Settings>();
  const [draft, setDraft] = useState<Texts>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const apply = (data: Settings) => { setSettings(data); setDraft(data.texts); };
  const loadInboxes = useCallback(() => {
    setError('');
    craQualificationApi.inboxes().then(items => {
      setInboxes(items);
      if (items.length === 1) setInboxId(items[0].id);
    }).catch(() => setError('Não foi possível carregar as caixas. Tente novamente.'));
  }, []);
  useEffect(loadInboxes, [loadInboxes]);
  useEffect(() => {
    if (!inboxId) return;
    setSettings(undefined); setSaved(false);
    craQualificationApi.show(inboxId).then(apply).catch(() => setError('Não foi possível carregar a configuração.'));
  }, [inboxId]);

  const run = async (action: () => Promise<Settings>) => {
    setSaving(true); setError(''); setSaved(false);
    try { apply(await action()); setSaved(true); } catch { setError('Não foi possível salvar. Confira os textos e tente novamente.'); }
    finally { setSaving(false); }
  };
  const dirty = Boolean(settings && draft && FIELDS.some(f => draft[f.key] !== settings.texts[f.key]));
  const stats = settings?.stats;

  return <section className="mx-auto max-w-4xl space-y-6 p-6">
    <header>
      <h1 className="text-2xl font-semibold">Boas-vindas e qualificação (anúncios)</h1>
      <p className="text-muted-foreground">Mensagens automáticas enviadas pelo WhatsApp quando um lead chega por anúncio, com perguntas para qualificar antes da equipe assumir.</p>
    </header>
    {error && <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    {!inboxes && !error && <p role="status">Carregando...</p>}
    {inboxes && !inboxes.length && <p>Nenhuma caixa de WhatsApp com a CRA conectada.</p>}
    {inboxes && inboxes.length > 1 && <label className="block text-sm">Caixa
      <select className="mt-1 block rounded-md border px-2 py-1" value={inboxId} onChange={e => setInboxId(e.target.value)}>
        <option value="">Selecione</option>
        {inboxes.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select></label>}
    {settings && draft && <>
      {settings.entries_paused && <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
        Os textos agora são do Typebot: uma automação substitui esta triagem para novas conversas. As conversas já em andamento terminam aqui, com os textos abaixo.</div>}
      <div className="flex items-center justify-between rounded-lg border p-4">
        <div>
          <strong>{settings.enabled ? 'Automação ligada' : 'Automação desligada'}</strong>
          <p className="text-sm text-muted-foreground">{settings.enabled && settings.since
            ? `Vale para conversas iniciadas desde ${new Date(settings.since).toLocaleString('pt-BR')}.`
            : 'Ligue para que novos leads de anúncio recebam as mensagens abaixo. Conversas já abertas não são afetadas.'}</p>
        </div>
        <Button type="button" variant={settings.enabled ? 'outline' : 'default'} disabled={!canUpdate || saving}
          onClick={() => run(() => craQualificationApi.update(inboxId, { enabled: !settings.enabled }))}>
          {settings.enabled ? 'Desligar' : 'Ligar'}
        </Button>
      </div>
      {stats && <div className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Estado da automação">
        <Stat label="Leads atendidos" value={stats.total} />
        <Stat label="Qualificados" value={stats.qualified} />
        <Stat label="Com problema" value={stats.stuck} warn={stats.stuck > 0} hint="Parados há mais de 10 min sem concluir" />
        <Stat label="Última entrada" value={stats.last_session_at ? new Date(stats.last_session_at).toLocaleString('pt-BR') : '—'} />
        {Object.entries(stats.by_state).map(([state, n]) => <Stat key={state} label={STATE_LABELS[state] || state} value={n} />)}
      </div>}
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); run(() => craQualificationApi.update(inboxId, { texts: draft })); }}>
        {FIELDS.map(f => <div key={f.key}>
          <label className="block text-sm font-medium" htmlFor={`cq-${f.key}`}>{f.label}</label>
          <p className="text-xs text-muted-foreground">{f.help}</p>
          <textarea id={`cq-${f.key}`} className="mt-1 w-full rounded-md border p-2 text-sm" rows={f.rows} maxLength={settings.max_length}
            disabled={!canUpdate} value={draft[f.key]} onChange={e => setDraft({ ...draft, [f.key]: e.target.value })} />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{draft[f.key].length}/{settings.max_length}</span>
            {draft[f.key] !== settings.defaults[f.key] && canUpdate &&
              <button type="button" className="underline" onClick={() => setDraft({ ...draft, [f.key]: settings.defaults[f.key] })}>Restaurar texto padrão</button>}
          </div>
        </div>)}
        {canUpdate && <div className="flex items-center gap-3">
          <Button type="submit" disabled={!dirty || saving}>{saving ? 'Salvando...' : 'Salvar mensagens'}</Button>
          {saved && <span role="status" className="text-sm text-green-700">Salvo. As próximas conversas já usam os novos textos.</span>}
        </div>}
      </form>
    </>}
  </section>;
}

function Stat({ label, value, warn, hint }: { label: string; value: number | string; warn?: boolean; hint?: string }) {
  return <div className={`rounded-lg border p-3 ${warn ? 'border-amber-400 bg-amber-50' : ''}`} title={hint}>
    <div className="text-xs text-muted-foreground">{label}</div>
    <div className="text-lg font-semibold">{value}</div>
  </div>;
}
