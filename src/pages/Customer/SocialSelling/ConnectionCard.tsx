import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ExternalLink, Loader2, LogIn, MessagesSquare, MonitorSmartphone, PlayCircle, RefreshCw, Server, UsersRound } from 'lucide-react';
import { Button } from '@evoapi/design-system';
import {
  DIRECT_RESULT, FOLLOWER_PARTIAL, FOLLOWER_RESULT, SESSION, TONE_CLASS, TONE_DOT, errorMessage, formatRelative, getLegacyRemoteScreenUrl,
} from './labels';
import { socialSellingApi, type Connection } from './socialSellingApi';

type Props = {
  inboxId: string;
  connection: Connection;
  canUpdate: boolean;
  onChanged: () => void;
};

/** Cartão "Conta conectada": navegador do homelab, sessão do Instagram e leitura de seguidores. */
export function ConnectionCard({ inboxId, connection, canUpdate, onChanged }: Props) {
  const [live, setLive] = useState<Connection>();
  const [busy, setBusy] = useState<string>();

  // O painel recarrega a cada 30 s; o dado mais novo do painel substitui a última consulta manual.
  useEffect(() => { setLive(undefined); }, [connection]);

  const data = live ?? connection;
  const { gateway, browser, follower_sync: sync, direct_sync: direct } = data;
  // Endereço salvo no servidor; o antigo deste navegador só vale até ser salvo em Configurações.
  const remoteUrl = gateway.remote_login_url || getLegacyRemoteScreenUrl(inboxId);

  const call = async (key: string, fn: () => Promise<Connection>, success?: string) => {
    setBusy(key);
    try {
      setLive(await fn());
      if (success) toast.success(success);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(undefined);
    }
  };

  const session = browser.session ? SESSION[browser.session] : undefined;
  const tone = !gateway.configured ? 'muted'
    : browser.paused || browser.session === 'bloqueada' ? 'danger'
      : browser.session === 'login_necessario' || browser.reachable === false ? 'warning'
        : session ? session.tone : 'neutral';
  const pending = sync.pending_new ?? 0;
  const limit = browser.openings_limit ?? 0;
  const pct = limit > 0 ? Math.min(100, Math.round((browser.openings_today / limit) * 100)) : 0;

  return (
    <section aria-label="Conta conectada" className="grid gap-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
            <MonitorSmartphone className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="font-semibold text-foreground">
              Conta conectada{browser.account && <span className="font-normal text-muted-foreground"> · @{browser.account.replace(/^@/, '')}</span>}
            </h2>
            {!gateway.configured ? (
              <p className="text-sm text-muted-foreground">
                O navegador do homelab ainda não está ligado.{' '}
                {!gateway.url
                  ? (gateway.url_set
                    ? 'O endereço do navegador no servidor é inválido (use https://).'
                    : 'Falta o endereço do navegador no servidor (SOCIAL_SELLING_GATEWAY_URL).')
                  : 'Falta o token do navegador no servidor.'}
                {' '}Enquanto isso, as aberturas sem conversa vão para Enviar à mão.
              </p>
            ) : (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE_CLASS[tone]}`}>
                  <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${TONE_DOT[tone]}`} />
                  {session?.label ?? 'Sem informação da sessão ainda'}
                </span>
                {browser.paused && <span className="text-foreground">Aberturas pelo navegador pausadas</span>}
              </div>
            )}
            {gateway.configured && browser.motivo_text && (browser.paused || browser.session === 'bloqueada') && (
              <p role="alert" className="mt-1 text-sm text-rose-700 dark:text-rose-300">Motivo: {browser.motivo_text}</p>
            )}
            {gateway.configured && browser.paused && (
              <p className="mt-1 text-sm text-muted-foreground">
                Entre na conta pela tela remota, resolva o que o Instagram pediu e clique em “Já resolvi, retomar”.
                Até lá, quem ainda não tem conversa com a Incon espera na fila; quem já conversa segue com o agente.
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {remoteUrl ? (
            <Button asChild size="sm" variant={browser.session === 'ok' ? 'outline' : 'default'}>
              <a href={remoteUrl} target="_blank" rel="noreferrer">
                <LogIn className="mr-1.5 h-4 w-4" aria-hidden /> Entrar na conta <ExternalLink className="ml-1 h-3 w-3" aria-hidden />
              </a>
            </Button>
          ) : (
            <Button size="sm" variant="outline" disabled title="Preencha o endereço da tela remota em Configurações">
              <LogIn className="mr-1.5 h-4 w-4" aria-hidden /> Entrar na conta
            </Button>
          )}
          {canUpdate && browser.paused && (
            <Button size="sm" onClick={() => call('confirm', () => socialSellingApi.confirmConnection(inboxId), 'Pedido de retomada enviado.')} disabled={!!busy}>
              {busy === 'confirm' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden /> : <PlayCircle className="mr-1.5 h-4 w-4" aria-hidden />}
              Já resolvi, retomar
            </Button>
          )}
          {canUpdate && gateway.configured && (
            <Button size="sm" variant="outline" onClick={() => call('sync', () => socialSellingApi.syncFollowers(inboxId), 'Leitura dos seguidores iniciada. Leva cerca de 30 segundos.')}
              disabled={!!busy || sync.running}>
              {busy === 'sync' || sync.running ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden /> : <UsersRound className="mr-1.5 h-4 w-4" aria-hidden />}
              Ler seguidores agora
            </Button>
          )}
          {canUpdate && gateway.configured && direct && (
            <Button size="sm" variant="outline" onClick={() => call('direct', () => socialSellingApi.syncDirect(inboxId), 'Leitura das conversas do Direct iniciada. Leva alguns minutos.')}
              disabled={!!busy || direct.running}>
              {busy === 'direct' || direct.running ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden /> : <MessagesSquare className="mr-1.5 h-4 w-4" aria-hidden />}
              Ler conversas do Direct
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => call('refresh', () => socialSellingApi.connection(inboxId))} disabled={!!busy}>
            <RefreshCw className={`mr-1.5 h-4 w-4 ${busy === 'refresh' ? 'animate-spin' : ''}`} aria-hidden /> Atualizar estado
          </Button>
        </div>
      </div>

      {gateway.configured && (
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Item icon={<Server className="h-3.5 w-3.5" aria-hidden />} label="Homelab">
            {browser.reachable === false ? <span className="text-rose-700 dark:text-rose-300">Fora do ar</span>
              : browser.reachable ? (browser.busy ? 'Online, ocupado agora' : 'Online') : 'Sem informação'}
            <Sub>{browser.checked_at ? `conferido ${formatRelative(browser.checked_at)}` : 'ainda não conferido'}</Sub>
            {browser.last_error && <Sub tone="danger">Último erro: {browser.last_error}</Sub>}
          </Item>
          <Item label="Seguidores">
            {sync.known_count != null ? `${sync.known_count} conhecidos` : '—'}
            {pending > 0 && (
              <Sub tone="warning">{pending} seguidor{pending === 1 ? '' : 'es'} novo{pending === 1 ? '' : 's'} aguardando a fila esvaziar</Sub>
            )}
            {sync.last_result && <Sub>{FOLLOWER_RESULT[sync.last_result] ?? sync.last_result}</Sub>}
            {sync.partial_reason && (
              <Sub tone="warning">
                Leitura incompleta {sync.last_partial_read_at ? formatRelative(sync.last_partial_read_at) : ''}
                {sync.partial_count != null ? `: ${sync.partial_count} lidos; ` : ': '}
                {FOLLOWER_PARTIAL[sync.partial_reason] ?? sync.partial_reason}
              </Sub>
            )}
          </Item>
          <Item label="Leitura de seguidores">
            {sync.running ? 'Lendo agora…' : sync.last_full_read_at ? `Última ${formatRelative(sync.last_full_read_at)}` : 'Ainda não leu'}
            {!sync.enabled ? <Sub>Leitura automática desligada</Sub> : (
              <Sub>
                {sync.next_check_at ? `próxima conferência ${formatRelative(sync.next_check_at)}` : 'próxima conferência em breve'}
                {sync.next_full_read_at && ` · leitura completa ${formatRelative(sync.next_full_read_at)}`}
              </Sub>
            )}
            {sync.last_error && <Sub tone="danger">Último erro: {sync.last_error}</Sub>}
          </Item>
          {direct && (
            <Item label="Conversas do Direct">
              {direct.running ? 'Lendo agora…' : direct.total_known != null ? `${direct.total_known} conversas conhecidas` : 'Ainda não leu'}
              {direct.last_read_at && (
                <Sub>
                  Última leitura {formatRelative(direct.last_read_at)}
                  {direct.last_result ? ` · ${DIRECT_RESULT[direct.last_result] ?? direct.last_result}` : ''}
                </Sub>
              )}
              {!!direct.marked && <Sub>{direct.marked} tirado{direct.marked === 1 ? '' : 's'} da fila (conversa em andamento)</Sub>}
              {!direct.fresh && (
                <Sub tone="warning">Aberturas pelo navegador esperam uma leitura completa (quem já conversa não recebe primeira mensagem)</Sub>
              )}
              {direct.last_error && <Sub tone="danger">Último erro: {direct.last_error}</Sub>}
            </Item>
          )}
          <Item label="Aberturas pelo navegador hoje">
            <span className="tabular-nums">{browser.openings_today}/{limit}</span>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Aberturas pelo navegador hoje"
              aria-valuenow={browser.openings_today} aria-valuemin={0} aria-valuemax={limit}>
              <div className={`h-full rounded-full ${pct >= 100 ? 'bg-amber-500' : 'bg-violet-500'}`} style={{ width: `${pct}%` }} />
            </div>
          </Item>
        </dl>
      )}
    </section>
  );
}

function Item({ label, icon, children }: { label: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-xs uppercase tracking-wide text-muted-foreground">{icon}{label}</dt>
      <dd className="mt-0.5 text-foreground">{children}</dd>
    </div>
  );
}

function Sub({ children, tone }: { children: ReactNode; tone?: 'warning' | 'danger' }) {
  const color = tone === 'danger' ? 'text-rose-700 dark:text-rose-300' : tone === 'warning' ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground';
  return <p className={`text-xs ${color}`}>{children}</p>;
}
