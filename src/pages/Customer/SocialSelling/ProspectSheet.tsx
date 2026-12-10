import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Ban, CheckCheck, ExternalLink, MessageSquare, RefreshCw, Send, ShieldCheck, Trash2,
} from 'lucide-react';
import {
  Button, Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, Textarea,
} from '@evoapi/design-system';
import { ACTION_LABEL, CLASSE, EVENT, FONTE, OPENING_CHANNEL, ORIGIN, errorMessage, formatDateTime, formatRelative } from './labels';
import { ErrorNotice, Loading, MessagePreview, OpeningCell, ProfileAvatar, StatusBadge } from './shared';
import { socialSellingApi, type Prospect, type ProspectAction } from './socialSellingApi';

type Props = {
  inboxId: string;
  prospectId: string | null;
  canUpdate: boolean;
  onClose: () => void;
  onChanged: () => void;
};

const MAX_OPENING = 320;

export function ProspectSheet({ inboxId, prospectId, canUpdate, onClose, onChanged }: Props) {
  const navigate = useNavigate();
  const [prospect, setProspect] = useState<Prospect>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [opening, setOpening] = useState('');
  const [notes, setNotes] = useState('');

  const load = (id: string) => {
    setError(undefined);
    socialSellingApi.prospect(inboxId, id).then(data => {
      setProspect(data);
      setOpening(data.opening_message || '');
      setNotes(data.profile_notes || '');
    }).catch(err => setError(errorMessage(err, 'Não foi possível abrir o contato.')));
  };

  useEffect(() => {
    setProspect(undefined);
    if (prospectId) load(prospectId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prospectId, inboxId]);

  const apply = async (key: string, fn: () => Promise<Prospect | unknown>, success: string | (() => string)) => {
    setBusy(key);
    try {
      const result = await fn();
      if (result && typeof result === 'object' && 'id' in (result as Prospect)) {
        const next = result as Prospect;
        setProspect(current => ({ ...current, ...next, events: next.events ?? current?.events }));
        setOpening(next.opening_message || '');
        setNotes(next.profile_notes || '');
      }
      toast.success(typeof success === 'function' ? success() : success);
      onChanged();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    } finally {
      setBusy(undefined);
    }
  };

  const act = (action: ProspectAction, success: string, body: Record<string, unknown> = {}) =>
    prospect && apply(action, () => socialSellingApi.action(inboxId, prospect.id, action, body), success);

  const sendNow = async () => {
    if (!prospect) return;
    if (!window.confirm(`Enviar agora a abertura para @${prospect.username}? A mensagem sai pelo Direct da Incon.`)) return;
    let message = 'Envio solicitado.';
    await apply('send_now', async () => {
      const { prospect: next, result } = await socialSellingApi.sendNow(inboxId, prospect.id, { ignore_hours: true });
      if (result?.action === 'abertura_agendada') message = 'Abertura agendada pelo navegador do homelab. Sai em instantes.';
      else if (result?.action && result.action !== 'abertura') message = ACTION_LABEL[result.action] ?? result.action;
      return next;
    }, () => message);
  };

  const accept = (next: Prospect) => {
    setProspect(current => ({ ...current, ...next, events: next.events ?? current?.events }));
    onChanged();
  };

  const skip = () => {
    if (!prospect) return;
    const reason = window.prompt('Motivo para pular este contato (opcional):', '');
    if (reason === null) return;
    void act('skip', 'Contato pulado.', { reason });
  };

  const remove = async () => {
    if (!prospect || !window.confirm(`Remover @${prospect.username} da lista? O histórico deste contato no Social Selling será apagado.`)) return;
    const ok = await apply('remove', () => socialSellingApi.remove(inboxId, prospect.id), 'Contato removido.');
    if (ok) onClose();
  };

  const dirtyOpening = prospect && opening !== (prospect.opening_message || '');
  const dirtyNotes = prospect && notes !== (prospect.profile_notes || '');
  const dossier = prospect?.dossier;
  const status = prospect?.status;
  const canSend = status && ['triado', 'nao_abordar', 'sem_janela', 'erro', 'abordagem_manual'].includes(status);
  const canApprove = status === 'nao_abordar' || (status === 'perdido' && !prospect?.approached_at);

  return (
    <Sheet open={!!prospectId} onOpenChange={open => { if (!open) onClose(); }}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        {!prospect && !error && <Loading label="Abrindo contato…" />}
        {error && <div className="p-4"><ErrorNotice message={error} onRetry={() => prospectId && load(prospectId)} /></div>}
        {prospect && (
          <div className="flex flex-col gap-6 pb-10">
            <SheetHeader className="gap-3 border-b border-border pb-5">
              <div className="flex items-center gap-3">
                <ProfileAvatar username={prospect.username} src={dossier?.profile_picture_url} size={52} />
                <div className="min-w-0">
                  <SheetTitle className="truncate text-lg">{prospect.display_name || `@${prospect.username}`}</SheetTitle>
                  <SheetDescription className="flex flex-wrap items-center gap-x-2 text-sm">
                    <a className="hover:underline" href={`https://instagram.com/${prospect.username}`} target="_blank" rel="noreferrer">
                      @{prospect.username}
                    </a>
                    <span aria-hidden>·</span>
                    <span>{ORIGIN[prospect.origin] ?? prospect.origin}</span>
                    {dossier?.seguidores != null && (<><span aria-hidden>·</span><span>{dossier.seguidores} seguidores</span></>)}
                  </SheetDescription>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={prospect.status} />
                {prospect.error_code && (
                  <span className="rounded-md bg-rose-500/10 px-2 py-0.5 font-mono text-xs text-rose-700 dark:text-rose-300">{prospect.error_code}</span>
                )}
                {prospect.opening_channel && (
                  <span className="text-xs text-muted-foreground">Abertura: {OPENING_CHANNEL[prospect.opening_channel] ?? prospect.opening_channel}</span>
                )}
                {prospect.conversation_id && (
                  <span className={`text-xs ${prospect.window_open ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground'}`}>
                    {prospect.window_open ? `Janela aberta até ${formatRelative(prospect.window_closes_at)}` : 'Janela de 24 h fechada'}
                  </span>
                )}
              </div>
            </SheetHeader>

            {prospect.opening_uncertain && (
              <div className="mx-4 grid gap-1 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm">
                <p className="text-foreground">O navegador não confirmou se a abertura chegou. Confira no Direct do Instagram e marque o resultado.</p>
                <OpeningCell inboxId={inboxId} prospect={prospect} canUpdate={canUpdate} onChanged={accept} />
              </div>
            )}

            {prospect.lost_reason && (
              <p className="mx-4 rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
                Perdido {formatRelative(prospect.lost_at)}: {prospect.lost_reason}
              </p>
            )}

            {canUpdate && (
              <div className="flex flex-wrap gap-2 px-4" role="group" aria-label="Ações do contato">
                {canSend && (
                  <Button size="sm" onClick={() => void sendNow()} disabled={!!busy}>
                    <Send className="mr-1.5 h-4 w-4" aria-hidden /> Enviar agora
                  </Button>
                )}
                {canApprove && (
                  <Button size="sm" variant="outline" onClick={() => act('approve', 'Contato aprovado para abordagem.')} disabled={!!busy}>
                    <ShieldCheck className="mr-1.5 h-4 w-4" aria-hidden /> Abordar mesmo assim
                  </Button>
                )}
                {prospect.status === 'abordagem_manual' && (
                  <Button size="sm" variant="outline" onClick={() => act('mark_sent', 'Marcado como enviado à mão.')} disabled={!!busy}>
                    <CheckCheck className="mr-1.5 h-4 w-4" aria-hidden /> Marcar como enviado à mão
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => act('retriage', 'Triagem refeita.')} disabled={!!busy}>
                  <RefreshCw className={`mr-1.5 h-4 w-4 ${busy === 'retriage' ? 'animate-spin' : ''}`} aria-hidden /> Refazer triagem
                </Button>
                {prospect.conversation_id && (
                  <Button size="sm" variant="outline" onClick={() => navigate(`/conversations/${prospect.conversation_id}`)}>
                    <MessageSquare className="mr-1.5 h-4 w-4" aria-hidden /> Abrir conversa
                  </Button>
                )}
                {!['ganho', 'perdido', 'pulado'].includes(prospect.status) && (
                  <Button size="sm" variant="ghost" onClick={skip} disabled={!!busy}>
                    <Ban className="mr-1.5 h-4 w-4" aria-hidden /> Pular
                  </Button>
                )}
                <Button size="sm" variant="ghost" className="text-rose-600 hover:text-rose-700 dark:text-rose-400" onClick={remove} disabled={!!busy}>
                  <Trash2 className="mr-1.5 h-4 w-4" aria-hidden /> Remover
                </Button>
              </div>
            )}

            <Section title="Triagem do perfil">
              {!dossier ? (
                <p className="text-sm text-muted-foreground">Ainda sem triagem.</p>
              ) : (
                <div className="grid gap-3">
                  <div className={`rounded-lg px-3 py-2 text-sm ring-1 ring-inset ${prospect.decision === 'abordar'
                    ? 'bg-emerald-500/5 ring-emerald-500/25' : 'bg-muted/60 ring-border'}`}>
                    <p className="font-medium text-foreground">
                      Decisão: {prospect.decision === 'abordar' ? 'abordar' : prospect.decision === 'nao_abordar' ? 'não abordar' : '—'}
                    </p>
                    {prospect.decision_reason && <p className="text-muted-foreground">{prospect.decision_reason}</p>}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <Fact label="Classe" value={CLASSE[dossier.classe || ''] ?? dossier.classe} />
                    <Fact label="Segmento" value={dossier.segmento} />
                    <Fact label="Confiança" value={dossier.confianca} />
                    <Fact label="Estágio visual" value={dossier.estagio_visual} />
                    <Fact label="Fonte" value={FONTE[dossier.fonte || ''] ?? dossier.fonte} />
                  </dl>
                  <dl className="grid gap-2">
                    {dossier.bio && <Fact label="Bio" value={dossier.bio} block />}
                    {dossier.gancho && <Fact label="Gancho" value={dossier.gancho} block />}
                    {dossier.grid && <Fact label="Grid" value={dossier.grid} block />}
                    {dossier.foto_perfil && <Fact label="Foto de perfil" value={dossier.foto_perfil} block />}
                    {dossier.abordagem && <Fact label="Ângulo da abordagem" value={dossier.abordagem} block />}
                  </dl>
                  {!!dossier.sinais?.length && (
                    <div className="flex flex-wrap gap-1.5">
                      {dossier.sinais.map(signal => (
                        <span key={signal} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{signal}</span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Section>

            <Section title="Descrição manual do perfil" hint="Para perfis pessoais ou fechados que a API não lê: descreva o que você viu. A triagem usa este texto.">
              <Textarea
                aria-label="Descrição manual do perfil"
                value={notes}
                rows={3}
                disabled={!canUpdate}
                onChange={event => setNotes(event.target.value)}
                placeholder="Ex.: engenheiro, fotos de família, sem sinal de marca ou revenda."
              />
              {canUpdate && dirtyNotes && (
                <div className="flex gap-2">
                  <Button size="sm" disabled={!!busy} onClick={() => apply('notes', async () => {
                    await socialSellingApi.updateProspect(inboxId, prospect.id, { profile_notes: notes });
                    return socialSellingApi.action(inboxId, prospect.id, 'retriage');
                  }, 'Descrição salva e triagem refeita.')}>Salvar e refazer triagem</Button>
                  <Button size="sm" variant="ghost" onClick={() => setNotes(prospect.profile_notes || '')}>Descartar</Button>
                </div>
              )}
            </Section>

            <Section title="Mensagem de abertura" hint="Cada parágrafo vira um bloco no Direct. Uma pergunta só, no fim.">
              <Textarea
                aria-label="Mensagem de abertura"
                value={opening}
                rows={5}
                maxLength={MAX_OPENING}
                disabled={!canUpdate || !!prospect.approached_at}
                onChange={event => setOpening(event.target.value)}
                placeholder="Gerada depois da triagem."
              />
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{prospect.approached_at ? `Enviada ${formatRelative(prospect.approached_at)}` : 'Ainda não enviada'}</span>
                <span className={opening.length > MAX_OPENING - 20 ? 'text-amber-600' : ''}>{opening.length}/{MAX_OPENING}</span>
              </div>
              {canUpdate && dirtyOpening && (
                <div className="flex gap-2">
                  <Button size="sm" disabled={!!busy || !opening.trim()} onClick={() => apply('opening',
                    () => socialSellingApi.updateProspect(inboxId, prospect.id, { opening_message: opening }), 'Mensagem salva.')}>
                    Salvar mensagem
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setOpening(prospect.opening_message || '')}>Descartar</Button>
                </div>
              )}
              <div className="rounded-xl bg-muted/50 p-3">
                <MessagePreview text={opening} empty="A mensagem aparece aqui depois da triagem." />
              </div>
            </Section>

            <Section title="Acompanhamento">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <Fact label="Follow-ups" value={`${prospect.followups_sent}/${prospect.max_followups}`} />
                <Fact label="Seguiu a conta" value={prospect.followed_at ? formatDateTime(prospect.followed_at) : '—'} />
                <Fact label="Abertura por" value={prospect.opening_channel ? OPENING_CHANNEL[prospect.opening_channel] : '—'} />
                <Fact label="Próximo follow-up" value={prospect.next_followup_at ? formatDateTime(prospect.next_followup_at) : '—'} />
                <Fact label="Nossa última mensagem" value={formatRelative(prospect.last_outgoing_at)} />
                <Fact label="Última da pessoa" value={formatRelative(prospect.last_incoming_at)} />
                <Fact label="Etapa no pipeline" value={prospect.pipeline_stage} />
                <Fact label="Desfecho" value={prospect.outcome} />
              </dl>
            </Section>

            <Section title="Linha do tempo">
              {!prospect.events?.length ? (
                <p className="text-sm text-muted-foreground">Sem eventos ainda.</p>
              ) : (
                <ol className="relative ml-1 border-l border-border">
                  {[...prospect.events].reverse().map((event, index) => (
                    <li key={`${event.at}-${index}`} className="mb-3 ml-4">
                      <span aria-hidden className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-background bg-violet-500" />
                      {EVENT[event.type] && <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{EVENT[event.type]}</p>}
                      <p className="text-sm text-foreground">{event.text}</p>
                      <time className="text-xs text-muted-foreground" dateTime={event.at}>{formatDateTime(event.at)}</time>
                    </li>
                  ))}
                </ol>
              )}
            </Section>

            <p className="px-4 text-xs text-muted-foreground">
              <a className="inline-flex items-center gap-1 hover:underline" href={`https://ig.me/m/${prospect.username}`} target="_blank" rel="noreferrer">
                Abrir Direct no Instagram <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            </p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="grid gap-2.5 px-4">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Fact({ label, value, block }: { label: string; value?: string | null; block?: boolean }) {
  return (
    <div className={block ? 'text-sm' : ''}>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-foreground">{value || '—'}</dd>
    </div>
  );
}
