import type { Deal, DealHistoryEvent, PipelineStage, PipelineTask, StageDefaultActivity } from '@/types/analytics';

/** Uma passagem do negócio por uma etapa: quando entrou, quando saiu e quem moveu. */
export interface StageVisit {
  stageId: string;
  enteredAt: string | null;
  leftAt: string | null;
  /** Quem trouxe o negócio para a etapa (null = entrada no funil ou automação). */
  movedBy: string | null;
  /** manual | automated | system | cross_pipeline (origem do movimento). */
  source: string | null;
}

export type JourneyState = 'done' | 'current' | 'todo';

const idOf = (value: unknown) => (typeof value === 'string' && value ? value : null);

/** Datas do backend chegam em ISO; `entered_at` do cartão vem em segundos. */
const toIso = (value?: string | number | null) => {
  if (value == null || value === '') return null;
  const date = typeof value === 'number' ? new Date(value * 1000) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

/**
 * Reconstrói as passagens por etapa a partir do histórico do negócio (`stage_moved`, vindo de
 * `stage_movements`). Sem nenhum movimento, o negócio está na etapa atual desde que entrou no funil.
 */
export function buildStageVisits(deal: Pick<Deal, 'history' | 'entered_at' | 'created_at'>, currentStageId: string | null | undefined): StageVisit[] {
  const moves = [...(deal.history || [])]
    .filter((event: DealHistoryEvent) => event.action === 'stage_moved' && idOf(event.changes?.current))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const entry = toIso(deal.entered_at) ?? toIso(deal.created_at as string | number | undefined);
  const visits: StageVisit[] = [];
  const first = moves[0];
  const initial = first ? idOf(first.changes?.previous) : currentStageId ?? null;
  if (initial) visits.push({ stageId: initial, enteredAt: entry, leftAt: first?.created_at ?? null, movedBy: null, source: 'system' });
  moves.forEach((move, index) => {
    visits.push({
      stageId: idOf(move.changes?.current) as string,
      enteredAt: move.created_at,
      leftAt: moves[index + 1]?.created_at ?? null,
      movedBy: move.actor?.name ?? null,
      source: move.source || null,
    });
  });
  return visits;
}

export function stageState(index: number, currentIndex: number, visitedIds: Set<string>, stageId: string): JourneyState {
  if (index === currentIndex) return 'current';
  if (visitedIds.has(stageId) || (visitedIds.size === 0 && index < currentIndex)) return 'done';
  return 'todo';
}

/** Etapa a que a tarefa pertence (modelos de etapa gravam `metadata.stage_id`). */
export const taskStageId = (task: Pick<PipelineTask, 'metadata'>) => idOf(task.metadata?.stage_id);

/**
 * Tarefas da etapa. As criadas à mão não têm etapa: ficam na etapa atual, que é onde o
 * vendedor as criou.
 */
export function tasksOfStage(tasks: PipelineTask[], stageId: string, currentStageId: string, knownStageIds: string[]) {
  return tasks.filter(task => {
    const owner = taskStageId(task);
    if (owner && knownStageIds.includes(owner)) return owner === stageId;
    return stageId === currentStageId;
  });
}

export const plannedActivities = (stage?: Pick<PipelineStage, 'default_activities'> | null): StageDefaultActivity[] => stage?.default_activities || [];

export function formatDueIn(hours: number) {
  if (!hours || hours <= 0) return 'Na entrada';
  if (hours < 24) return `Em ${hours} h`;
  const days = Math.round(hours / 24);
  return `Em ${days} ${days === 1 ? 'dia' : 'dias'}`;
}

export function formatSpan(from?: string | null, to?: string | null, now = Date.now()) {
  if (!from) return '—';
  const start = new Date(from).getTime();
  const end = to ? new Date(to).getTime() : now;
  if (Number.isNaN(start) || Number.isNaN(end)) return '—';
  const minutes = Math.max(0, Math.round((end - start) / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h`;
  return `${Math.floor(hours / 24)} dias`;
}
