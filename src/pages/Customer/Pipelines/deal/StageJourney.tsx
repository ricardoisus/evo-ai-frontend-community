import { useEffect, useRef } from 'react';
import { Check, ChevronLeft, ChevronRight, MoveRight } from 'lucide-react';
import { getContactAvatarStyle, getContactInitials } from '@/utils/chat/avatarHelpers';
import type { JourneyState } from './journeyModel';

export interface JourneyStage { id: string; name: string }

interface StageJourneyProps {
  stages: JourneyStage[];
  currentId: string;
  selectedId: string;
  states: Record<string, JourneyState>;
  ownerName?: string;
  ownerAvatar?: string;
  /** false com o negócio ganho/perdido: o botão aparece, mas pede para reabrir. */
  canMove: boolean;
  moving?: boolean;
  onSelect: (stageId: string) => void;
  onMove: (stageId: string) => void;
}

const STATE_LABEL: Record<JourneyState, string> = { current: 'etapa atual', done: 'já percorrida', todo: 'ainda não percorrida' };

/**
 * Jornada do negócio. Clicar numa etapa só a SELECIONA (para ver atividades e registro dela);
 * o negócio só muda de etapa pelo botão explícito "Mover para cá".
 */
export default function StageJourney({ stages, currentId, selectedId, states, ownerName, ownerAvatar, canMove, moving, onSelect, onMove }: StageJourneyProps) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Centraliza a etapa selecionada rolando só a lista (scrollIntoView também rolaria o quadro sob o modal).
    const list = ref.current;
    const node = list?.querySelector<HTMLElement>('[data-selected="true"]');
    if (list && node) {
      const listBox = list.getBoundingClientRect();
      const nodeBox = node.getBoundingClientRect();
      list.scrollLeft = Math.max(0, list.scrollLeft + (nodeBox.left + nodeBox.width / 2) - (listBox.left + listBox.width / 2));
    }
  }, [selectedId]);
  const scroll = (delta: number) => ref.current?.scrollBy?.({ left: delta, behavior: 'smooth' });
  return (
    <div className="deal-journey">
      <ol ref={ref} className="deal-journey-track" aria-label="Jornada do negócio">
        {stages.map((stage, index) => {
          const state = states[stage.id] ?? 'todo';
          const selected = stage.id === selectedId;
          return (
            <li key={stage.id} className={`deal-step is-${state}${selected ? ' is-selected' : ''}`} data-selected={selected} aria-current={state === 'current' ? 'step' : undefined}>
              <button type="button" className="deal-step-button" aria-pressed={selected} aria-label={`${stage.name}, ${STATE_LABEL[state]}`} title={`Ver ${stage.name}`} onClick={() => onSelect(stage.id)}>
                <span className="deal-step-dot" aria-hidden="true">{state === 'done' ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}</span>
                <span className="deal-step-name">{stage.name}</span>
              </button>
              {state === 'current' && (ownerAvatar
                ? <img className="deal-step-owner" src={ownerAvatar} alt="" />
                : <span className="deal-step-owner" style={getContactAvatarStyle(ownerName)} aria-hidden="true">{getContactInitials(ownerName) || '·'}</span>)}
              {selected && state !== 'current' && (
                <button type="button" className="deal-step-move" disabled={!canMove || moving} title={canMove ? `Mover o negócio para ${stage.name}` : 'Reabra o negócio para mudar de etapa'} onClick={() => onMove(stage.id)}>
                  <MoveRight className="h-3.5 w-3.5" aria-hidden="true" />Mover para cá
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {stages.length > 5 && (
        <div className="deal-journey-nav">
          <button type="button" aria-label="Etapas anteriores" onClick={() => scroll(-280)}><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" aria-label="Próximas etapas" onClick={() => scroll(280)}><ChevronRight className="h-4 w-4" /></button>
        </div>
      )}
      <span className="sr-only" aria-live="polite">{stages.find(stage => stage.id === selectedId)?.name === stages.find(stage => stage.id === currentId)?.name ? '' : `Etapa ${stages.find(stage => stage.id === selectedId)?.name} selecionada`}</span>
    </div>
  );
}
