import { useEffect, useState } from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Switch,
} from '@evoapi/design-system';
import {
  conversationIA,
  controlIA,
  errorMessage,
  type ConversationIA as IAState,
} from '@/services/agents/vetorialService';
import { Status } from './Shared';
export function ConversationIA({
  id,
  assignee,
  editable,
}: {
  id: string;
  assignee: boolean;
  editable: boolean;
}) {
  const [state, setState] = useState<IAState>();
  const [absent, setAbsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setState(undefined);
    setAbsent(false);
    setError('');
    const refresh = () =>
      conversationIA(id)
        .then(x => {
          if (active) {
            setState(x);
            setError('');
          }
        })
        .catch(e => {
          if (active) {
            if (e?.response?.status === 404) setAbsent(true);
            else setError(errorMessage(e));
          }
        });
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [id, retry]);
  async function control(action: 'pause' | 'resume', clear = false) {
    if (!state) return;
    setBusy(true);
    setError('');
    try {
      await controlIA(id, action, state.version, clear);
      setConfirm(false);
      setRetry(x => x + 1);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  if (absent) return null;
  const blocked = !state || !!error || state.mode === 'off' || !state.eligible;
  const on = !blocked && !state.paused;
  const label = error
    ? 'IA indisponível'
    : !state
      ? 'Consultando IA…'
      : state.mode === 'off'
        ? 'IA desligada para todos'
        : !state.eligible
          ? 'IA não atende este contato'
          : state.paused
            ? 'IA desativada nesta conversa'
            : state.health !== 'healthy'
              ? 'IA indisponível'
              : 'IA atendendo';
  return (
    <aside className="va-conversation" aria-label="Controle interno da IA">
      <div className="va-row va-between">
        <Status
          value={
            error || !state
              ? 'unavailable'
              : state.mode === 'off' || !state.eligible
                ? 'inactive'
                : state.paused
                  ? 'paused'
                  : state.health !== 'healthy'
                    ? 'unavailable'
                    : 'attending'
          }
          label={label}
        />
        {state && (
          <label className="va-row">
            <span>Atendimento por IA</span>
            <Switch
              aria-label="Atendimento por IA"
              checked={on}
              disabled={!editable || busy || blocked}
              onCheckedChange={(next: boolean) => {
                if (!next) void control('pause');
                else if (assignee) setConfirm(true);
                else void control('resume');
              }}
            />
          </label>
        )}
      </div>
      {state?.paused && state.reason && (
        <p>
          Somente equipe · Motivo:{' '}
          {{
            pausa_manual: 'Desativada por uma pessoa',
            human: 'Alguém da equipe escreveu',
            humano: 'Alguém da equipe escreveu',
            human_message: 'Alguém da equipe escreveu',
            assignment: 'Conversa atribuída a uma pessoa',
            atribuicao_humana: 'Conversa atribuída a uma pessoa',
            handoff: 'A IA pediu ajuda da equipe',
            silent: 'A IA encerrou sem responder',
            envio_incerto: 'Envio sem confirmação',
            fora_da_lista: 'Contato fora das regras de atendimento',
            ia_desativada: 'Etiqueta ia-desativada (pessoa, agente ou vigia de falhas)',
          }[state.reason] || 'Pausa registrada'}
        </p>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          <Button variant="outline" onClick={() => setRetry(x => x + 1)}>
            Verificar status da IA
          </Button>
        </p>
      )}
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="va-dialog">
          <DialogHeader>
            <DialogTitle>Devolver à IA?</DialogTitle>
            <DialogDescription>
              O responsável humano será removido. O status e a leitura da conversa serão
              preservados.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Cancelar
            </Button>
            <Button disabled={busy} onClick={() => control('resume', true)}>
              Remover responsável e devolver
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </aside>
  );
}
