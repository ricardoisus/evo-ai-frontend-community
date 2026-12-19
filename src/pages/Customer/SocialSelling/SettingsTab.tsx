import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { Button, Switch, Textarea } from '@evoapi/design-system';
import { MessagePreview } from './shared';
import { TriggerCards, validateTriggers } from './TriggerCards';
import { clearLegacyRemoteScreenUrl, errorMessage, getLegacyRemoteScreenUrl, isHttpsUrl, parseUsernames } from './labels';
import { socialSellingApi, type Overview, type Settings } from './socialSellingApi';

type Props = {
  inboxId: string;
  settings: Settings;
  canUpdate: boolean;
  onSaved: (overview: Overview) => void;
  /** Endereço do gateway lido do servidor (somente leitura). */
  gatewayUrl?: string | null;
};

const FOLLOWUP_KEYS = ['1', '2', '3'] as const;

function validate(form: Settings): string | null {
  if (form.hours_start < 0 || form.hours_end > 24 || form.hours_start >= form.hours_end) return 'O horário de início precisa ser antes do fim (0 a 24 h).';
  if (form.max_openings_per_day < 0 || form.max_followups_per_day < 0) return 'Os limites diários não podem ser negativos.';
  if (form.opening_interval_min[0] > form.opening_interval_min[1]) return 'No intervalo entre aberturas, o mínimo precisa ser menor que o máximo.';
  if (form.followup_interval_min[0] > form.followup_interval_min[1]) return 'No intervalo entre follow-ups, o mínimo precisa ser menor que o máximo.';
  if (form.followup_after_hours < 1 || form.followup_after_hours > 23) return 'A espera do follow-up precisa ficar entre 1 e 23 h (a janela da Meta é de 24 h).';
  if (form.max_followups < 0 || form.max_followups > 3) return 'O máximo de follow-ups vai de 0 a 3.';
  if (form.remote_login_url?.trim() && !isHttpsUrl(form.remote_login_url)) return 'O endereço da tela remota precisa começar com https://';
  if (!between(form.follower_sync_minutes, 5, 1440)) return 'A conferência de seguidores novos precisa ficar entre 5 e 1440 minutos.';
  if (!between(form.follower_full_read_hours, 1, 168)) return 'A leitura completa dos seguidores precisa ficar entre 1 e 168 horas.';
  if (!between(form.browser_openings_per_day, 0, 60)) return 'As aberturas pelo navegador por dia vão de 0 a 60.';
  return validateTriggers(form);
}

function between(value: number | undefined, min: number, max: number) {
  return value == null || (Number.isFinite(value) && value >= min && value <= max);
}

const excludeText = (settings: Settings) => (settings.exclude_usernames ?? []).join('\n');

/** Migração: endereço antigo guardado só neste navegador entra no formulário para ser salvo no servidor. */
const withLegacyRemote = (settings: Settings, inboxId: string): Settings => {
  const legacy = settings.remote_login_url ? '' : getLegacyRemoteScreenUrl(inboxId);
  return legacy ? { ...settings, remote_login_url: legacy } : settings;
};

const sameSettings = (a: Settings, b: Settings) =>
  JSON.stringify({ ...a, remote_login_url: a.remote_login_url || null }) === JSON.stringify({ ...b, remote_login_url: b.remote_login_url || null });

export function SettingsTab({ inboxId, settings, canUpdate, onSaved, gatewayUrl }: Props) {
  const [form, setForm] = useState<Settings>(() => withLegacyRemote(settings, inboxId));
  const [exclude, setExclude] = useState(() => excludeText(settings));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const dirty = !sameSettings(form, settings);
  const legacyPending = !settings.remote_login_url && !!form.remote_login_url && form.remote_login_url === getLegacyRemoteScreenUrl(inboxId);

  // Painel recarregado: o formulário acompanha o servidor enquanto ninguém mexeu nele.
  const baseline = useRef(form);
  useEffect(() => {
    const next = withLegacyRemote(settings, inboxId);
    if (sameSettings(form, baseline.current)) { setForm(next); setExclude(excludeText(next)); }
    baseline.current = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, inboxId]);

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setForm(current => ({ ...current, [key]: value }));
  const num = (value: string) => (value === '' ? 0 : Number(value));

  const changeExclude = (text: string) => {
    setExclude(text);
    set('exclude_usernames', parseUsernames(text));
  };

  const discard = () => {
    setForm(settings);
    setExclude(excludeText(settings));
    setProblem(null);
  };

  const save = async () => {
    const issue = validate(form);
    setProblem(issue);
    if (issue) return;
    setSaving(true);
    try {
      const rest: Partial<Settings> = { ...form, remote_login_url: form.remote_login_url?.trim() || null };
      delete rest.enabled;
      delete rest.paused_reason;
      const overview = await socialSellingApi.saveSettings(inboxId, rest);
      clearLegacyRemoteScreenUrl(inboxId); // o endereço agora mora no servidor
      onSaved(overview);
      baseline.current = overview.settings;
      setForm(overview.settings);
      setExclude(excludeText(overview.settings));
      toast.success('Configurações salvas.');
    } catch (err) {
      toast.error(errorMessage(err, 'Não foi possível salvar.'));
    } finally {
      setSaving(false);
    }
  };

  const disabled = !canUpdate || saving;

  return (
    <form noValidate className="grid gap-5" onSubmit={event => { event.preventDefault(); void save(); }}>
      <Card title="Abordagem automática" description="Com a opção ligada, perfis aprovados na triagem que já têm conversa com a Incon recebem a abertura sozinhos. Desligada, a triagem continua e a abertura espera você clicar em Enviar agora.">
        <label className="flex items-center justify-between gap-4">
          <span className="text-sm text-foreground">Enviar aberturas automaticamente</span>
          <Switch
            aria-label="Enviar aberturas automaticamente"
            checked={form.auto_approach}
            onCheckedChange={(value: boolean) => set('auto_approach', value)}
            disabled={disabled}
          />
        </label>
      </Card>

      <Card title="Horário e limites" description={`Envios só dentro do horário, no fuso ${form.timezone || 'America/Sao_Paulo'}. Fora dele, tudo espera o próximo início.`}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField label="Início (h)" value={form.hours_start} min={0} max={23} disabled={disabled} onChange={value => set('hours_start', num(value))} />
          <NumberField label="Fim (h)" value={form.hours_end} min={1} max={24} disabled={disabled} onChange={value => set('hours_end', num(value))} />
          <NumberField label="Aberturas por dia" value={form.max_openings_per_day} min={0} disabled={disabled} onChange={value => set('max_openings_per_day', num(value))} />
          <NumberField label="Follow-ups por dia" value={form.max_followups_per_day} min={0} disabled={disabled} onChange={value => set('max_followups_per_day', num(value))} />
        </div>
      </Card>

      <Card title="Navegador do homelab e seguidores" description="O navegador do homelab lê os seguidores da conta e envia a abertura para quem ainda não tem conversa com a Incon. Sem ele, essas aberturas vão para Enviar à mão.">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="grid gap-1.5">
            <span className="text-sm font-medium text-foreground">Endereço do navegador (gateway)</span>
            <p className="rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
              {gatewayUrl || 'Não configurado'}
            </p>
            <p className="text-xs text-muted-foreground">
              O endereço e o token do navegador ficam só no servidor (SOCIAL_SELLING_GATEWAY_URL, https://): a tela não muda
              para onde o token vai.
            </p>
          </div>
          <TextField label="Endereço da tela remota" value={form.remote_login_url ?? ''} placeholder="https://ig-login.exemplo.com"
            disabled={disabled} onChange={value => set('remote_login_url', value)}
            hint={legacyPending
              ? 'Trazido deste navegador (onde ficava antes). Salve para guardar no servidor e valer para todos.'
              : 'Abre no botão “Entrar na conta”. Protegido pelo Cloudflare Access.'} />
        </div>
        <label className="flex items-center justify-between gap-4">
          <span className="text-sm text-foreground">Procurar seguidores novos automaticamente</span>
          <Switch
            aria-label="Procurar seguidores novos automaticamente"
            checked={!!form.follower_sync_enabled}
            onCheckedChange={(value: boolean) => set('follower_sync_enabled', value)}
            disabled={disabled}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <NumberField label="Conferir seguidores a cada (min)" value={form.follower_sync_minutes} min={5} max={1440} disabled={disabled}
            onChange={value => set('follower_sync_minutes', num(value))} />
          <NumberField label="Leitura completa a cada (h)" value={form.follower_full_read_hours} min={1} max={168} disabled={disabled}
            onChange={value => set('follower_full_read_hours', num(value))} />
          <NumberField label="Aberturas pelo navegador por dia" value={form.browser_openings_per_day} min={0} max={60} disabled={disabled}
            onChange={value => set('browser_openings_per_day', num(value))} />
        </div>
        <label className="grid gap-1.5 text-sm">
          <span className="text-muted-foreground">Contas que nunca devem ser abordadas</span>
          <Textarea
            aria-label="Contas que nunca devem ser abordadas"
            rows={3}
            value={exclude}
            disabled={disabled}
            placeholder={'@time.incon\n@amiga.da.loja'}
            onChange={event => changeExclude(event.target.value)}
          />
          <span className="text-xs text-muted-foreground">Uma por linha ou separadas por vírgula. Seguidores nesta lista são ignorados.</span>
        </label>
      </Card>

      <Card title="Ritmo" description="Intervalos aleatórios entre envios, para soar como uma pessoa e proteger a conta.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField label="Entre aberturas: mín. (min)" value={form.opening_interval_min[0]} min={0} disabled={disabled}
            onChange={value => set('opening_interval_min', [num(value), form.opening_interval_min[1]])} />
          <NumberField label="Entre aberturas: máx. (min)" value={form.opening_interval_min[1]} min={0} disabled={disabled}
            onChange={value => set('opening_interval_min', [form.opening_interval_min[0], num(value)])} />
          <NumberField label="Entre follow-ups: mín. (min)" value={form.followup_interval_min[0]} min={0} disabled={disabled}
            onChange={value => set('followup_interval_min', [num(value), form.followup_interval_min[1]])} />
          <NumberField label="Entre follow-ups: máx. (min)" value={form.followup_interval_min[1]} min={0} disabled={disabled}
            onChange={value => set('followup_interval_min', [form.followup_interval_min[0], num(value)])} />
        </div>
      </Card>

      <Card title="Follow-ups" description="Se a pessoa não responder, a retomada sai depois da espera, dentro do horário e só enquanto a janela de 24 h da Meta estiver aberta.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField label="Esperar sem resposta (h)" value={form.followup_after_hours} min={1} max={23} disabled={disabled} onChange={value => set('followup_after_hours', num(value))} />
          <NumberField label="Máximo de follow-ups" value={form.max_followups} min={0} max={3} disabled={disabled} onChange={value => set('max_followups', num(value))} />
        </div>
        <div className="grid gap-5">
          {FOLLOWUP_KEYS.slice(0, Math.max(form.max_followups, 0)).map(key => (
            <div key={key} className="grid gap-3 lg:grid-cols-[1fr_minmax(0,320px)]">
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium text-foreground">Follow-up {key}</span>
                <Textarea
                  aria-label={`Texto do follow-up ${key}`}
                  rows={4}
                  value={form.followup_messages?.[key] ?? ''}
                  disabled={disabled}
                  onChange={event => set('followup_messages', { ...form.followup_messages, [key]: event.target.value })}
                />
                <span className="text-xs text-muted-foreground">Linha em branco separa os balões. {'{nome}'} vira “, primeiro nome” (ou some, se não houver nome).</span>
              </label>
              <div className="rounded-xl bg-muted/50 p-3">
                <MessagePreview text={(form.followup_messages?.[key] ?? '').replace(/\{nome\}/g, ', Ana')} />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <TriggerCards form={form} set={set} disabled={disabled} />

      {problem && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{problem}</p>}
      {canUpdate && (
        <div className="sticky bottom-0 -mx-1 flex items-center justify-end gap-3 border-t border-border bg-background/90 px-1 py-3 backdrop-blur">
          {dirty && <span className="text-xs text-muted-foreground">Alterações não salvas</span>}
          <Button type="button" variant="ghost" disabled={!dirty || saving} onClick={discard}>Descartar</Button>
          <Button type="submit" disabled={!dirty || saving}>
            <Save className="mr-1.5 h-4 w-4" aria-hidden /> {saving ? 'Salvando…' : 'Salvar configurações'}
          </Button>
        </div>
      )}
    </form>
  );
}

function Card({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h3 className="font-semibold text-foreground">{title}</h3>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function NumberField({ label, value, onChange, min, max, disabled }: {
  label: string; value: number; onChange: (value: string) => void; min?: number; max?: number; disabled?: boolean;
}) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        className="h-9 rounded-md border border-input bg-background px-3 text-foreground tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        disabled={disabled}
        onChange={event => onChange(event.target.value)}
      />
    </label>
  );
}

function TextField({ label, value, onChange, placeholder, hint, disabled }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; hint?: string; disabled?: boolean;
}) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <input
        type="text"
        inputMode="url"
        aria-label={label}
        className="h-9 rounded-md border border-input bg-background px-3 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={event => onChange(event.target.value)}
      />
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}
