import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, Clock, Hand, Instagram, Loader2, MessageCircle, Play, Plus, Send, Settings2,
  ShieldAlert, Sparkles, UserCheck, UserX, Users,
} from 'lucide-react';
import { Button, Switch } from '@evoapi/design-system';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import { ACTION_LABEL, errorMessage, formatPercent, formatRelative } from './labels';
import { AddProspectsDialog } from './AddProspectsDialog';
import { ConnectionCard } from './ConnectionCard';
import { LostTab } from './LostTab';
import { ManualTab } from './ManualTab';
import { ProspectSheet } from './ProspectSheet';
import { ProspectsTab } from './ProspectsTab';
import { SettingsTab } from './SettingsTab';
import { ErrorNotice, Loading } from './shared';
import { socialSellingApi, type Overview, type SocialInbox } from './socialSellingApi';

const ADMIN_ROLES = ['super_admin', 'account_owner', 'administrator', 'admin'];
const STORAGE_KEY = 'social-selling:inbox';
const REFRESH_MS = 30_000;

type Tab = 'contacts' | 'manual' | 'lost' | 'settings';

export default function SocialSelling() {
  const { user, isLoading } = useAuth();
  const { can, loading, isReady } = usePermissions();
  if (isLoading || loading || !isReady) return <div className="p-8"><Loading label="Conferindo permissões…" /></div>;
  if (!ADMIN_ROLES.includes(user?.role?.key || '') || !can('automation_rules', 'read')) {
    return <p role="alert" className="p-8 text-sm text-muted-foreground">Somente administradores acessam o Social Selling.</p>;
  }
  return <SocialSellingScreen canUpdate={can('automation_rules', 'update')} canCreate={can('automation_rules', 'create')} />;
}

function SocialSellingScreen({ canUpdate, canCreate }: { canUpdate: boolean; canCreate: boolean }) {
  const [inboxes, setInboxes] = useState<SocialInbox[]>();
  const [inboxId, setInboxId] = useState('');
  const [overview, setOverview] = useState<Overview>();
  const [error, setError] = useState<string>();
  const [tab, setTab] = useState<Tab>('contacts');
  const [refreshKey, setRefreshKey] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [remoteKey, setRemoteKey] = useState(0);

  const loadInboxes = useCallback(() => {
    setError(undefined);
    socialSellingApi.inboxes().then(items => {
      setInboxes(items);
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const pick = items.find(item => item.id === saved) ?? items.find(item => item.enabled) ?? items[0];
      if (pick) setInboxId(pick.id);
    }).catch(err => setError(errorMessage(err, 'Não foi possível carregar as caixas do Instagram.')));
  }, []);

  useEffect(loadInboxes, [loadInboxes]);

  const loadOverview = useCallback((id: string, quiet = false) => {
    if (!quiet) setOverview(undefined);
    return socialSellingApi.overview(id)
      .then(data => { setOverview(data); setError(undefined); })
      .catch(err => { if (!quiet) setError(errorMessage(err, 'Não foi possível carregar o Social Selling desta caixa.')); });
  }, []);

  useEffect(() => {
    if (!inboxId) return;
    window.localStorage.setItem(STORAGE_KEY, inboxId);
    void loadOverview(inboxId);
  }, [inboxId, loadOverview]);

  useEffect(() => {
    if (!inboxId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadOverview(inboxId, true);
      setRefreshKey(value => value + 1);
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [inboxId, loadOverview]);

  const refreshAll = () => { void loadOverview(inboxId, true); setRefreshKey(value => value + 1); };

  const toggleEnabled = async (next: boolean) => {
    if (!overview) return;
    if (!next) {
      const reason = window.prompt('Pausar o Social Selling desta caixa? Nenhuma abertura ou follow-up sai até você ligar de novo.\n\nMotivo (opcional):', '');
      if (reason === null) return;
      await run('pause', () => socialSellingApi.pause(inboxId, reason || 'Pausado no painel'), 'Social Selling pausado.');
    } else {
      if (!window.confirm('Ligar o Social Selling? As aberturas e follow-ups voltam a sair dentro do horário configurado.')) return;
      await run('resume', () => socialSellingApi.resume(inboxId), 'Social Selling ligado.');
    }
  };

  const run = async (key: string, fn: () => Promise<Overview>, success: string) => {
    setBusy(key);
    try {
      setOverview(await fn());
      toast.success(success);
      setRefreshKey(value => value + 1);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(undefined);
    }
  };

  const runStep = async () => {
    setBusy('run');
    try {
      const result = await socialSellingApi.run(inboxId);
      const label = ACTION_LABEL[result.action] ?? result.action;
      toast.success(result.detail ? `${label}: ${result.detail}` : label);
      if (result.prospect_id) setOpenId(result.prospect_id);
      refreshAll();
    } catch (err) {
      toast.error(errorMessage(err, 'O passo não rodou.'));
    } finally {
      setBusy(undefined);
    }
  };

  const manualCount = overview?.stats.by_status.abordagem_manual ?? 0;
  const lostCount = overview?.stats.by_situation?.perdidos ?? 0;

  if (error && !overview) {
    return <Page><ErrorNotice message={error} onRetry={inboxId ? () => loadOverview(inboxId) : loadInboxes} /></Page>;
  }
  if (!inboxes) return <Page><Loading label="Carregando caixas…" /></Page>;
  if (!inboxes.length) {
    return (
      <Page>
        <Header />
        <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Nenhuma caixa do Instagram conectada. Conecte um perfil em Canais para usar o Social Selling.
        </div>
      </Page>
    );
  }

  return (
    <Page>
      <Header>
        {inboxes.length > 1 && (
          <label className="grid gap-1 text-xs text-muted-foreground">
            Caixa do Instagram
            <select
              aria-label="Caixa do Instagram"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
              value={inboxId}
              onChange={event => { setOpenId(null); setInboxId(event.target.value); }}
            >
              {inboxes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        )}
        {canCreate && (
          <Button onClick={() => setAdding(true)} disabled={!overview}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden /> Adicionar perfis
          </Button>
        )}
      </Header>

      {!overview ? <Loading label="Carregando painel…" /> : (
        <>
          {overview.connection && (
            <ConnectionCard inboxId={inboxId} connection={overview.connection} canUpdate={canUpdate} remoteKey={remoteKey} onChanged={refreshAll} />
          )}
          <StatusBar overview={overview} canUpdate={canUpdate} busy={busy} onToggle={toggleEnabled} onRun={runStep} />
          <HealthAlerts overview={overview} />
          <Kpis overview={overview} />

          <div className="flex flex-wrap gap-1 border-b border-border" role="tablist" aria-label="Seções do Social Selling">
            <TabButton id="contacts" current={tab} onSelect={setTab} icon={<Users className="h-4 w-4" aria-hidden />} label="Contatos" />
            <TabButton id="manual" current={tab} onSelect={setTab} icon={<Hand className="h-4 w-4" aria-hidden />} label="Enviar à mão" count={manualCount} />
            <TabButton id="lost" current={tab} onSelect={setTab} icon={<UserX className="h-4 w-4" aria-hidden />} label="Perdidos" count={lostCount} muted />
            <TabButton id="settings" current={tab} onSelect={setTab} icon={<Settings2 className="h-4 w-4" aria-hidden />} label="Configurações" />
          </div>

          <div role="tabpanel">
            {tab === 'contacts' && (
              <ProspectsTab inboxId={inboxId} stats={overview.stats} refreshKey={refreshKey} canUpdate={canUpdate} onOpen={setOpenId} onChanged={refreshAll} />
            )}
            {tab === 'manual' && <ManualTab inboxId={inboxId} refreshKey={refreshKey} canUpdate={canUpdate} onOpen={setOpenId} onChanged={refreshAll} />}
            {tab === 'lost' && (
              <LostTab inboxId={inboxId} stats={overview.stats} refreshKey={refreshKey} canUpdate={canUpdate} onOpen={setOpenId} onChanged={refreshAll} />
            )}
            {tab === 'settings' && (
              <SettingsTab inboxId={inboxId} settings={overview.settings} canUpdate={canUpdate} onSaved={setOverview}
                onRemoteSaved={() => setRemoteKey(value => value + 1)} />
            )}
          </div>

          <ProspectSheet inboxId={inboxId} prospectId={openId} canUpdate={canUpdate} onClose={() => setOpenId(null)} onChanged={refreshAll} />
          <AddProspectsDialog inboxId={inboxId} open={adding} onOpenChange={setAdding} onAdded={refreshAll} />
        </>
      )}
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="h-full w-full overflow-y-auto">
      <div className="mx-auto grid w-full max-w-7xl content-start gap-6 px-4 py-6 sm:px-6 lg:px-8">{children}</div>
    </div>
  );
}

function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-amber-400 via-rose-500 to-fuchsia-600 text-white shadow-sm">
          <Instagram className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Social Selling</h1>
          <p className="text-sm text-muted-foreground">Triagem, abertura e follow-up no Direct do Instagram, com a IA conduzindo até o time comercial.</p>
        </div>
      </div>
      {children && <div className="flex flex-wrap items-end gap-3">{children}</div>}
    </header>
  );
}

function StatusBar({ overview, canUpdate, busy, onToggle, onRun }: {
  overview: Overview; canUpdate: boolean; busy?: string; onToggle: (next: boolean) => void; onRun: () => void;
}) {
  const { settings, health } = overview;
  const on = settings.enabled;
  const last = health.last_run_result;
  return (
    <section
      aria-label="Estado da automação"
      className={`flex flex-col gap-4 rounded-xl border p-4 lg:flex-row lg:items-center ${on
        ? 'border-emerald-500/30 bg-emerald-500/[0.04]' : 'border-amber-500/30 bg-amber-500/[0.05]'}`}
    >
      <div className="flex flex-1 items-center gap-3">
        <span className="relative flex h-3 w-3" aria-hidden>
          {on && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
          <span className={`relative inline-flex h-3 w-3 rounded-full ${on ? 'bg-emerald-500' : 'bg-amber-500'}`} />
        </span>
        <div className="min-w-0">
          <p className="font-medium text-foreground">
            {on ? 'Ativo' : 'Pausado'}
            {!on && settings.paused_reason && <span className="font-normal text-muted-foreground"> · {settings.paused_reason}</span>}
            {on && !settings.auto_approach && <span className="font-normal text-muted-foreground"> · aberturas só manuais</span>}
          </p>
          <p className="text-sm text-muted-foreground">
            {health.in_business_hours
              ? `Dentro do horário (${settings.hours_start}h–${settings.hours_end}h)`
              : `Fora do horário (${settings.hours_start}h–${settings.hours_end}h, Brasília)`}
            {health.next_send_at && ` · próximo envio ${formatRelative(health.next_send_at)}`}
            {health.last_run_at && ` · último passo ${formatRelative(health.last_run_at)}`}
            {last && `: ${ACTION_LABEL[last.action] ?? last.action}${last.detail ? ` (${last.detail})` : ''}`}
          </p>
        </div>
      </div>
      {canUpdate && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={onRun} disabled={!!busy}>
            {busy === 'run' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden /> : <Play className="mr-1.5 h-4 w-4" aria-hidden />}
            Rodar um passo agora
          </Button>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <Switch aria-label={on ? 'Pausar Social Selling' : 'Ligar Social Selling'} checked={on} disabled={!!busy} onCheckedChange={onToggle} />
            {on ? 'Ligado' : 'Desligado'}
          </label>
        </div>
      )}
    </section>
  );
}

function HealthAlerts({ overview }: { overview: Overview }) {
  const { health } = overview;
  const alerts = useMemo(() => {
    const list: Array<{ title: string; text: string; severe?: boolean }> = [];
    if (!health.agent) list.push({ title: 'Sem agente de IA nesta caixa', text: 'Ligue um agente ao canal em Agentes de IA; sem ele, ninguém responde quem voltar a falar.', severe: true });
    else if (!health.agent_key) list.push({ title: `O agente ${health.agent.name} está sem chave de IA`, text: 'Cadastre a chave da OpenAI no agente (Gerenciar chaves API). A triagem e as mensagens usam essa chave.', severe: true });
    if (!health.graph_token) list.push({ title: 'Sem acesso à API de perfis da Meta', text: 'A triagem não consegue ler bio e grid; só funciona com descrição manual do perfil.' });
    if (!health.failure_watch) list.push({ title: 'Vigia de falhas desligado', text: 'Se o agente travar ou a Meta recusar uma mensagem, ninguém será avisado.' });
    return list;
  }, [health]);
  if (!alerts.length) return null;
  return (
    <div className="grid gap-2">
      {alerts.map(alert => (
        <div key={alert.title} role="alert"
          className={`flex gap-3 rounded-xl border px-4 py-3 text-sm ${alert.severe ? 'border-rose-500/30 bg-rose-500/5' : 'border-amber-500/30 bg-amber-500/5'}`}>
          {alert.severe
            ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden />
            : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />}
          <div><p className="font-medium text-foreground">{alert.title}</p><p className="text-muted-foreground">{alert.text}</p></div>
        </div>
      ))}
    </div>
  );
}

function Kpis({ overview }: { overview: Overview }) {
  const { stats } = overview;
  const by = stats.by_status;
  const queue = (by.pendente_triagem ?? 0) + (by.triado ?? 0) + (by.verificando_envio ?? 0) + (by.abordagem_manual ?? 0);
  const items = [
    { label: 'Na fila', value: queue, hint: `${by.abordagem_manual ?? 0} para enviar à mão`, icon: Clock },
    { label: 'Aguardando resposta', value: by.abordado ?? 0, hint: 'abertura ou follow-up enviado', icon: Send },
    { label: 'Em conversa', value: by.respondeu ?? 0, hint: 'a IA está conduzindo', icon: MessageCircle },
    { label: 'Passaram o contato', value: stats.funnel.ganhos, hint: `${stats.funnel.perdidos} perdidos`, icon: UserCheck },
    { label: 'Taxa de resposta', value: formatPercent(stats.funnel.taxa_resposta), hint: `${stats.funnel.responderam} de ${stats.funnel.abordados} abordados`, icon: Sparkles },
  ];
  const today = stats.today;
  const ratio = (value: number, limit: number) => (limit > 0 ? Math.min(100, Math.round((value / limit) * 100)) : 0);
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      {items.map(item => (
        <div key={item.label} className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium uppercase tracking-wide">{item.label}</span>
            <item.icon className="h-4 w-4" aria-hidden />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{item.value}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.hint}</p>
        </div>
      ))}
      <div className="rounded-xl border border-border bg-card p-4">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Envios de hoje</span>
        <Meter label="Aberturas" value={today.openings} limit={today.limit_openings} pct={ratio(today.openings, today.limit_openings)} />
        <Meter label="Follow-ups" value={today.followups} limit={today.limit_followups} pct={ratio(today.followups, today.limit_followups)} />
      </div>
    </div>
  );
}

function Meter({ label, value, limit, pct }: { label: string; value: number; limit: number; pct: number }) {
  return (
    <div className="mt-2">
      <div className="flex justify-between text-xs"><span className="text-muted-foreground">{label}</span><span className="tabular-nums text-foreground">{value}/{limit}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`${label} hoje`} aria-valuenow={value} aria-valuemin={0} aria-valuemax={limit}>
        <div className={`h-full rounded-full ${pct >= 100 ? 'bg-amber-500' : 'bg-violet-500'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function TabButton({ id, current, onSelect, icon, label, count, muted }: {
  id: Tab; current: Tab; onSelect: (tab: Tab) => void; icon: ReactNode; label: string; count?: number; muted?: boolean;
}) {
  const active = id === current;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={() => onSelect(id)}
      className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active
        ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
    >
      {icon}{label}
      {!!count && (
        <span className={`rounded-full px-1.5 text-xs tabular-nums ${muted
          ? 'bg-muted text-muted-foreground' : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'}`}>{count}</span>
      )}
    </button>
  );
}
