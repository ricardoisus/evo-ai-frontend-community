import { useState } from 'react';
import { toast } from 'sonner';
import {
  Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Textarea,
} from '@evoapi/design-system';
import { errorMessage, parseUsernames } from './labels';
import { socialSellingApi, type Origin } from './socialSellingApi';

type Props = { inboxId: string; open: boolean; onOpenChange: (open: boolean) => void; onAdded: () => void };

const ORIGINS: Array<{ value: Origin; label: string; hint: string }> = [
  { value: 'novo_seguidor', label: 'Novos seguidores', hint: 'Pessoas que acabaram de seguir a Incon.' },
  { value: 'lista', label: 'Lista selecionada', hint: 'Perfis que você separou para abordar.' },
  { value: 'manual', label: 'Outro', hint: 'Qualquer outro perfil.' },
  { value: 'teste', label: 'Teste (simulação)', hint: 'Simula um novo seguidor só com a descrição abaixo; o perfil real não é lido.' },
];

export function AddProspectsDialog({ inboxId, open, onOpenChange, onAdded }: Props) {
  const [raw, setRaw] = useState('');
  const [origin, setOrigin] = useState<Origin>('novo_seguidor');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [skipped, setSkipped] = useState<Array<{ username: string; reason: string }>>([]);
  const usernames = parseUsernames(raw);

  const reset = () => { setRaw(''); setNotes(''); setSkipped([]); setOrigin('novo_seguidor'); };

  const submit = async () => {
    if (!usernames.length) return;
    setSaving(true);
    try {
      const result = await socialSellingApi.addProspects(inboxId, {
        usernames: usernames.join('\n'),
        origin,
        profile_notes: usernames.length === 1 && notes.trim() ? notes.trim() : undefined,
      });
      const created = result.created?.length ?? 0;
      if (created) toast.success(`${created} perfil${created === 1 ? '' : 's'} na fila de triagem.`);
      onAdded();
      if (result.skipped?.length) {
        setSkipped(result.skipped);
        setRaw('');
      } else {
        reset();
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(errorMessage(err, 'Não foi possível adicionar os perfis.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={value => { if (!value) reset(); onOpenChange(value); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar perfis</DialogTitle>
          <DialogDescription>
            Cole os @ (um por linha, ou separados por vírgula). Cada perfil passa pela triagem antes de qualquer mensagem.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void submit(); }}>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium text-foreground">Perfis</span>
            <Textarea
              aria-label="Perfis do Instagram"
              rows={5}
              value={raw}
              autoFocus
              onChange={event => setRaw(event.target.value)}
              placeholder={'@marca.semijoias\n@joias.da.ana\ninstagram.com/outra.marca'}
            />
            <span className="text-xs text-muted-foreground">
              {usernames.length ? `${usernames.length} perfil${usernames.length === 1 ? '' : 's'} reconhecido${usernames.length === 1 ? '' : 's'}` : 'Nenhum perfil reconhecido ainda'}
            </span>
          </label>

          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium text-foreground">Origem</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {ORIGINS.map(option => (
                <label
                  key={option.value}
                  className={`cursor-pointer rounded-lg border px-3 py-2 text-sm transition-colors ${origin === option.value
                    ? 'border-foreground bg-muted/60' : 'border-border hover:border-foreground/40'}`}
                >
                  <input type="radio" name="origin" className="sr-only" value={option.value}
                    checked={origin === option.value} onChange={() => setOrigin(option.value)} />
                  <span className="block font-medium text-foreground">{option.label}</span>
                  <span className="block text-xs text-muted-foreground">{option.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {usernames.length === 1 && (
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium text-foreground">Descrição do perfil (opcional)</span>
              <Textarea
                aria-label="Descrição do perfil"
                rows={3}
                value={notes}
                onChange={event => setNotes(event.target.value)}
                placeholder="Para perfil pessoal ou fechado, que a API não lê: o que você viu (profissão, fotos, sinais de marca ou revenda)."
              />
            </label>
          )}

          {!!skipped.length && (
            <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm">
              <p className="font-medium text-foreground">Não adicionados</p>
              <ul className="mt-1 text-muted-foreground">
                {skipped.map(item => <li key={item.username}>@{item.username}: {item.reason}</li>)}
              </ul>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => { reset(); onOpenChange(false); }}>Cancelar</Button>
            <Button type="submit" disabled={!usernames.length || saving}>
              {saving ? 'Adicionando…' : `Adicionar${usernames.length ? ` ${usernames.length}` : ''}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
