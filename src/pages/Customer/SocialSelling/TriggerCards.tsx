import { useState, type ReactNode } from 'react';
import { Switch, Textarea } from '@evoapi/design-system';
import type { Settings } from './socialSellingApi';
import { parseUsernames } from './labels';

type Props = {
  form: Settings;
  disabled: boolean;
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
};

const lines = (text: string) => text.split('\n').map(item => item.trim()).filter(Boolean);
const words = (text: string) => text.split(/[,\n]+/).map(item => item.trim()).filter(Boolean);

export function validateTriggers(form: Settings): string | null {
  if (!form.comment_keywords) return null; // servidor antigo: campos ausentes
  if (!form.comment_keywords.length || form.comment_keywords.length > 20 || form.comment_keywords.some(k => k.length < 2 || k.length > 40))
    return 'Informe de 1 a 20 palavras-gatilho, cada uma com 2 a 40 caracteres.';
  const replies = form.comment_public_replies ?? [];
  if (form.comment_public_reply_enabled && !replies.length) return 'Informe ao menos uma resposta pública ou desligue a resposta no comentário.';
  if (replies.length > 10 || replies.some(r => r.length > 300)) return 'São até 10 respostas públicas, com até 300 caracteres cada.';
  const dm = form.comment_private_reply?.trim() ?? '';
  if (!dm || dm.length > 900) return 'A mensagem no Direct precisa ter de 1 a 900 caracteres.';
  const button = form.comment_button_title?.trim() ?? '';
  if (!button || button.length > 20) return 'O texto do botão precisa ter de 1 a 20 caracteres.';
  const hours = form.diagnostic_reminder_hours ?? 0;
  if (hours < 0.5 || hours > 23) return 'A espera do lembrete precisa ficar entre 0,5 e 23 h.';
  const reminder = form.diagnostic_reminder_text?.trim() ?? '';
  if (!reminder || reminder.length > 600) return 'O lembrete precisa ter de 1 a 600 caracteres.';
  if ((form.comment_only_usernames ?? []).length > 20) return 'São até 20 contas de teste.';
  return null;
}

export function TriggerCards({ form, disabled, set }: Props) {
  if (!form.comment_keywords) return null;
  const testing = (form.comment_only_usernames ?? []).length > 0;

  return (
    <Card title="Comentário e Story com palavra-gatilho"
      description="Quem comenta uma publicação, ou responde a um Story, com uma das palavras recebe a mensagem no Direct com um botão. Ao tocar, o agente de IA da caixa faz o diagnóstico.">
      <Toggle label="Responder comentários com a palavra-gatilho" checked={!!form.comment_trigger_enabled} disabled={disabled}
        onChange={value => set('comment_trigger_enabled', value)} />
      <Toggle label="Responder Stories com a palavra-gatilho" checked={!!form.story_trigger_enabled} disabled={disabled}
        onChange={value => set('story_trigger_enabled', value)} />

      <ListField label="Palavras-gatilho" value={form.comment_keywords} parse={words} separator=", " rows={2} disabled={disabled}
        onChange={value => set('comment_keywords', value)}
        hint="Separadas por vírgula. Vale a palavra inteira, sem diferenciar maiúsculas ou acentos." />

      <ListField label="Contas de teste" value={form.comment_only_usernames ?? []} parse={parseUsernames} separator={'\n'} rows={2} disabled={disabled}
        onChange={value => set('comment_only_usernames', value)}
        hint={testing ? 'Em teste: só estas contas recebem resposta.' : 'Vazio: responde a qualquer pessoa.'} />

      <Toggle label="Também responder no próprio comentário" checked={!!form.comment_public_reply_enabled} disabled={disabled}
        onChange={value => set('comment_public_reply_enabled', value)} />
      {form.comment_public_reply_enabled && (
        <ListField label="Respostas públicas" value={form.comment_public_replies ?? []} parse={lines} separator={'\n'} rows={4} disabled={disabled}
          onChange={value => set('comment_public_replies', value)} hint="Uma por linha. A cada comentário sai uma delas, sorteada." />
      )}

      <Field label="Mensagem no Direct" hint="{nome} vira o primeiro nome (ou some, se não houver nome).">
        <Textarea aria-label="Mensagem no Direct" rows={4} maxLength={900} disabled={disabled} value={form.comment_private_reply ?? ''}
          onChange={event => set('comment_private_reply', event.target.value)} />
      </Field>
      <Field label="Texto do botão" hint={`${(form.comment_button_title ?? '').length}/20 caracteres`}>
        <input type="text" aria-label="Texto do botão" maxLength={20} disabled={disabled} className={INPUT}
          value={form.comment_button_title ?? ''} onChange={event => set('comment_button_title', event.target.value)} />
      </Field>

      <Field label="Lembrete depois de (h)" hint="Para quem começou o diagnóstico e parou.">
        <input type="number" aria-label="Lembrete depois de (h)" min={0.5} max={23} step={0.5} disabled={disabled} className={INPUT}
          value={form.diagnostic_reminder_hours ?? ''} onChange={event => set('diagnostic_reminder_hours', Number(event.target.value))} />
      </Field>
      <Field label="Texto do lembrete">
        <Textarea aria-label="Texto do lembrete" rows={2} maxLength={600} disabled={disabled} value={form.diagnostic_reminder_text ?? ''}
          onChange={event => set('diagnostic_reminder_text', event.target.value)} />
      </Field>
    </Card>
  );
}

const INPUT = 'h-9 rounded-md border border-input bg-background px-3 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';

function Card({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h3 className="font-semibold text-foreground">{title}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function Toggle({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span className="text-sm text-foreground">{label}</span>
      <Switch aria-label={label} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </label>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

/** Lista editada como texto: mantém o que a pessoa digita e acompanha o valor quando ele muda por fora (descartar, recarregar). */
function ListField({ label, value, parse, separator, rows, hint, disabled, onChange }: {
  label: string; value: string[]; parse: (text: string) => string[]; separator: string; rows: number; hint: string;
  disabled: boolean; onChange: (value: string[]) => void;
}) {
  const [text, setText] = useState(() => value.join(separator));
  const shown = JSON.stringify(parse(text)) === JSON.stringify(value) ? text : value.join(separator);

  return (
    <Field label={label} hint={hint}>
      <Textarea aria-label={label} rows={rows} disabled={disabled} value={shown}
        onChange={event => { setText(event.target.value); onChange(parse(event.target.value)); }} />
    </Field>
  );
}
