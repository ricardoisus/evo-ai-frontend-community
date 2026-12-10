import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { Button, Switch, Textarea } from '@evoapi/design-system';
import { MessagePreview } from './shared';
import { errorMessage } from './labels';
import { socialSellingApi, type Overview, type Settings } from './socialSellingApi';

type Props = { inboxId: string; settings: Settings; canUpdate: boolean; onSaved: (overview: Overview) => void };

const FOLLOWUP_KEYS = ['1', '2', '3'] as const;

function validate(form: Settings): string | null {
  if (form.hours_start < 0 || form.hours_end > 24 || form.hours_start >= form.hours_end) return 'O horário de início precisa ser antes do fim (0 a 24 h).';
  if (form.max_openings_per_day < 0 || form.max_followups_per_day < 0) return 'Os limites diários não podem ser negativos.';
  if (form.opening_interval_min[0] > form.opening_interval_min[1]) return 'No intervalo entre aberturas, o mínimo precisa ser menor que o máximo.';
  if (form.followup_interval_min[0] > form.followup_interval_min[1]) return 'No intervalo entre follow-ups, o mínimo precisa ser menor que o máximo.';
  if (form.followup_after_hours < 1 || form.followup_after_hours > 23) return 'A espera do follow-up precisa ficar entre 1 e 23 h (a janela da Meta é de 24 h).';
  if (form.max_followups < 0 || form.max_followups > 3) return 'O máximo de follow-ups vai de 0 a 3.';
  return null;
}

export function SettingsTab({ inboxId, settings, canUpdate, onSaved }: Props) {
  const [form, setForm] = useState<Settings>(settings);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(settings);

  useEffect(() => { if (!dirty) setForm(settings); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings]);

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setForm(current => ({ ...current, [key]: value }));
  const num = (value: string) => (value === '' ? 0 : Number(value));

  const save = async () => {
    const issue = validate(form);
    setProblem(issue);
    if (issue) return;
    setSaving(true);
    try {
      const rest: Partial<Settings> = { ...form };
      delete rest.enabled;
      delete rest.paused_reason;
      const overview = await socialSellingApi.saveSettings(inboxId, rest);
      onSaved(overview);
      setForm(overview.settings);
      toast.success('Configurações salvas.');
    } catch (err) {
      toast.error(errorMessage(err, 'Não foi possível salvar.'));
    } finally {
      setSaving(false);
    }
  };

  const disabled = !canUpdate || saving;

  return (
    <form className="grid gap-5" onSubmit={event => { event.preventDefault(); void save(); }}>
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

      {problem && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{problem}</p>}
      {canUpdate && (
        <div className="sticky bottom-0 -mx-1 flex items-center justify-end gap-3 border-t border-border bg-background/90 px-1 py-3 backdrop-blur">
          {dirty && <span className="text-xs text-muted-foreground">Alterações não salvas</span>}
          <Button type="button" variant="ghost" disabled={!dirty || saving} onClick={() => { setForm(settings); setProblem(null); }}>Descartar</Button>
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
