import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, CircleDashed, Clock, Loader2, MessageSquare, Plus } from 'lucide-react';
import { Button, Input } from '@evoapi/design-system';
import { toast } from 'sonner';
import { pipelineTasksService } from '@/services/pipelines/pipelineTasksService';
import type { PipelineTask } from '@/types/analytics';
import type { DealTabProps } from '../dealContext';
import { dayKey, formatDateTime, formatDay } from '../dealFormat';
import StageJourney from '../StageJourney';
import { buildStageVisits, formatDueIn, formatSpan, plannedActivities, stageState, tasksOfStage, type JourneyState } from '../journeyModel';

const TASK_TYPES: Array<{ value: PipelineTask['task_type']; label: string }> = [
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'call', label: 'Ligação' },
  { value: 'email', label: 'E-mail' },
  { value: 'meeting', label: 'Reunião' },
  { value: 'note', label: 'Nota' },
  { value: 'other', label: 'Outra' },
];
const cap = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);
const typeLabel = (type: string) => TASK_TYPES.find(option => option.value === type)?.label || type;

const STATUS_LABEL: Record<PipelineTask['status'], string> = {
  pending: 'Aguardando',
  completed: 'Concluída',
  cancelled: 'Cancelada',
  overdue: 'Com atraso',
};

const STATE_TITLE: Record<JourneyState, string> = { current: 'Etapa atual', done: 'Etapa já percorrida', todo: 'Etapa prevista' };
const SOURCE_LABEL: Record<string, string> = { manual: 'manualmente', automated: 'por automação', system: 'pelo sistema', cross_pipeline: 'de outro pipeline' };

export default function ActivitiesTab({ deal, pipeline, pipelineId, setTab, patchDeal, reload }: DealTabProps) {
  const [tasks, setTasks] = useState<PipelineTask[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewStageId, setViewStageId] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<PipelineTask['task_type']>('follow_up');
  const [due, setDue] = useState('');

  const fetchTasks = useCallback(async () => {
    try {
      const result = await pipelineTasksService.getTasksForItem(pipelineId, deal.id);
      setTasks(result.data || []);
      setFailed(false);
    } catch {
      setTasks((deal.tasks as unknown as PipelineTask[]) || []);
      setFailed(true);
    }
  }, [pipelineId, deal.id, deal.tasks]);

  useEffect(() => {
    void fetchTasks();
  }, [fetchTasks]);

  const stages = useMemo(() => pipeline?.stages || [], [pipeline?.stages]);
  const currentId = deal.pipeline_stage_id || deal.stage_id || '';
  const currentIndex = Math.max(0, stages.findIndex(stage => stage.id === currentId));
  const owner = deal.owner as { name?: string; avatar_url?: string } | null | undefined;
  const isOpen = (deal.deal_status ?? 'open') === 'open';

  // A etapa em vista volta à atual quando o negócio muda de etapa (por aqui, pelo seletor ou pelo kanban)
  useEffect(() => {
    setViewStageId(null);
    setSelectedId(null);
  }, [currentId]);

  const viewId = viewStageId && stages.some(stage => stage.id === viewStageId) ? viewStageId : currentId;
  const viewStage = stages.find(stage => stage.id === viewId);
  const viewIndex = stages.findIndex(stage => stage.id === viewId);

  const visits = useMemo(() => buildStageVisits(deal, currentId), [deal, currentId]);
  const visitedIds = useMemo(() => new Set(visits.map(visit => visit.stageId)), [visits]);
  const states = useMemo(() => Object.fromEntries(stages.map((stage, index) => [stage.id, stageState(index, currentIndex, visitedIds, stage.id)])) as Record<string, JourneyState>, [stages, currentIndex, visitedIds]);
  const viewState: JourneyState = states[viewId] ?? 'current';
  const lastVisit = [...visits].reverse().find(visit => visit.stageId === viewId) ?? null;

  const stageTasks = useMemo(() => tasksOfStage(tasks || [], viewId, currentId, stages.map(stage => stage.id)), [tasks, viewId, currentId, stages]);
  const planned = viewState === 'todo' ? plannedActivities(viewStage) : [];

  const groups = useMemo(() => {
    const map = new Map<string, PipelineTask[]>();
    [...stageTasks]
      .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'))
      .forEach(task => {
        const key = task.due_date ? dayKey(task.due_date) : 'sem-data';
        map.set(key, [...(map.get(key) || []), task]);
      });
    return [...map.entries()];
  }, [stageTasks]);

  const selected = stageTasks.find(task => task.id === selectedId) ?? null;
  const doneCount = stageTasks.filter(task => task.status === 'completed').length;

  const selectStage = (stageId: string) => {
    setViewStageId(stageId === currentId ? null : stageId);
    setSelectedId(null);
    setCreating(false);
  };

  const moveHere = async (stageId: string) => {
    const previous = currentId;
    const name = stages.find(stage => stage.id === stageId)?.name ?? 'a nova etapa';
    setMoving(true);
    const ok = await patchDeal({ pipeline_stage_id: stageId }, { pipeline_stage_id: stageId, stage_id: stageId });
    setMoving(false);
    if (!ok) return;
    toast.success(`Negócio movido para ${name}.`, {
      action: { label: 'Desfazer', onClick: () => void patchDeal({ pipeline_stage_id: previous }, { pipeline_stage_id: previous, stage_id: previous }) },
    });
  };

  const create = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      const task = await pipelineTasksService.createTask(pipelineId, deal.id, {
        title: title.trim(),
        task_type: type,
        due_date: due ? new Date(due).toISOString() : undefined,
      });
      setTasks(current => [...(current || []), task]);
      setSelectedId(task.id);
      setTitle('');
      setDue('');
      setCreating(false);
      toast.success('Atividade criada.');
    } catch {
      toast.error('Não foi possível criar a atividade.');
    } finally {
      setSaving(false);
    }
  };

  const complete = async (task: PipelineTask) => {
    const previous = tasks;
    setTasks(current => (current || []).map(item => (item.id === task.id ? { ...item, status: 'completed' } : item)));
    try {
      const updated = await pipelineTasksService.completeTask(pipelineId, task.id);
      setTasks(current => (current || []).map(item => (item.id === task.id ? updated : item)));
      // Follow-up concluído: o servidor apaga o selo do negócio; recarrega para sumir na hora.
      if (task.task_type === 'follow_up' && deal.needs_follow_up) void reload();
    } catch {
      setTasks(previous);
      toast.error('Não foi possível concluir a atividade.');
    }
  };

  const chipOf = (task: PipelineTask) => (task.status === 'completed' ? 'ok' : task.overdue ? 'danger' : 'wait');
  const chipText = (task: PipelineTask) => (task.overdue && task.status !== 'completed' ? 'Com atraso' : STATUS_LABEL[task.status] || task.status);

  return (
    <div className="deal-activities">
      {stages.length > 0 && (
        <StageJourney
          stages={stages}
          currentId={currentId}
          selectedId={viewId}
          states={states}
          ownerName={owner?.name}
          ownerAvatar={owner?.avatar_url}
          canMove={isOpen}
          moving={moving}
          onSelect={selectStage}
          onMove={stageId => void moveHere(stageId)}
        />
      )}
      <div className="deal-activities-split">
        <section className="deal-activities-list" aria-label={viewState === 'current' ? 'Próximas atividades' : `Atividades de ${viewStage?.name ?? 'etapa'}`}>
          <header>
            <div>
              <h2>{viewState === 'current' ? 'Próximas atividades' : viewStage?.name ?? 'Atividades'}</h2>
              {viewState !== 'current' && <p>{STATE_TITLE[viewState]}</p>}
            </div>
            {stageTasks.length > 0 && <span className="deal-progress" aria-label={`${doneCount} de ${stageTasks.length} ${stageTasks.length === 1 ? 'concluída' : 'concluídas'}`}>{doneCount}/{stageTasks.length}</span>}
          </header>
          <div className="deal-activities-scroll">
            {tasks === null ? (
              <div className="deal-tab-skeleton" role="status" aria-label="Carregando atividades"><span /><span /></div>
            ) : (
              <>
                {groups.map(([key, items]) => (
                  <div key={key} className="deal-activity-day">
                    <h3>{key === 'sem-data' ? 'Sem data' : cap(formatDay(new Date(`${key}T12:00:00`)))}<span>{items.length} {items.length === 1 ? 'atividade' : 'atividades'}</span></h3>
                    <ul>
                      {items.map(task => {
                        const done = task.status === 'completed';
                        return (
                          <li key={task.id} className={selectedId === task.id ? 'is-selected' : ''}>
                            <button type="button" className="deal-activity-item" aria-pressed={selectedId === task.id} onClick={() => setSelectedId(task.id)}>
                              <span className={`deal-activity-title${done ? ' is-done' : ''}`}>{task.title}</span>
                              <span className="deal-activity-meta">
                                <Clock className="h-3 w-3" aria-hidden="true" />{task.due_date ? new Date(task.due_date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—'}
                                <em className={`deal-chip is-${chipOf(task)}`}>{chipText(task)}</em>
                              </span>
                            </button>
                            {done
                              ? <CheckCircle2 className="deal-activity-done" aria-label="Concluída" />
                              : <button type="button" className="deal-activity-check" aria-label={`Concluir ${task.title}`} onClick={() => void complete(task)}><Check className="h-3.5 w-3.5" /></button>}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
                {planned.length > 0 && (
                  <div className="deal-activity-day is-planned">
                    <h3>Previstas para esta etapa<span>{planned.length}</span></h3>
                    <ul>
                      {planned.map((activity, index) => (
                        <li key={`${activity.title}-${index}`}>
                          <div className="deal-activity-item is-planned">
                            <span className="deal-activity-title"><CircleDashed className="h-3.5 w-3.5" aria-hidden="true" />{activity.title}</span>
                            <span className="deal-activity-meta">{typeLabel(activity.task_type)} · {formatDueIn(activity.due_in_hours)}<em className="deal-chip">Prevista</em></span>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <p className="deal-planned-note">São criadas automaticamente quando o negócio chega a esta etapa.</p>
                  </div>
                )}
                {groups.length === 0 && planned.length === 0 && (
                  <p className="deal-empty-note">
                    {failed ? 'Não foi possível carregar as atividades.' : viewState === 'current' ? 'Nenhuma atividade cadastrada para esta etapa.' : viewState === 'done' ? 'Nenhuma atividade foi registrada nesta etapa.' : 'Esta etapa não tem atividades previstas.'}
                  </p>
                )}
                {viewState === 'current' && deal.scheduled_actions?.length > 0 && (
                  <div className="deal-activity-day">
                    <h3>Ações agendadas<span>{deal.scheduled_actions.length}</span></h3>
                    <ul>
                      {deal.scheduled_actions.map((action, index) => (
                        <li key={String(action.id || index)}>
                          <div className="deal-activity-item is-static">
                            <span className="deal-activity-title">{String(action.action_type || 'Ação')}</span>
                            <span className="deal-activity-meta"><Clock className="h-3 w-3" aria-hidden="true" />{formatDateTime(action.scheduled_for as string)}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
          {viewState === 'current' && (
            <footer className="deal-activities-new">
              {creating && (
                <form className="deal-activity-form" onSubmit={event => { event.preventDefault(); void create(); }}>
                  <Input aria-label="Título da atividade" placeholder="O que precisa ser feito?" value={title} onChange={event => setTitle(event.target.value)} autoFocus />
                  <div>
                    <select aria-label="Tipo da atividade" value={type} onChange={event => setType(event.target.value as PipelineTask['task_type'])}>
                      {TASK_TYPES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                    <input aria-label="Data e hora" type="datetime-local" value={due} onChange={event => setDue(event.target.value)} />
                  </div>
                  <div className="deal-activity-form-actions">
                    <Button type="button" variant="ghost" size="sm" onClick={() => setCreating(false)}>Cancelar</Button>
                    <Button type="submit" size="sm" disabled={!title.trim() || saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Criar'}</Button>
                  </div>
                </form>
              )}
              <button type="button" className="deal-activity-add" aria-expanded={creating} onClick={() => setCreating(open => !open)}>
                <Plus className="h-4 w-4" aria-hidden="true" />Nova atividade
              </button>
            </footer>
          )}
        </section>
        <section className="deal-activities-detail" aria-label="Detalhe da atividade">
          {selected ? (
            <>
              <header><h2>{selected.title}</h2><em className={`deal-chip is-${chipOf(selected)}`}>{chipText(selected)}</em></header>
              <dl>
                <div><dt>Tipo</dt><dd>{typeLabel(selected.task_type)}</dd></div>
                <div><dt>Agendada</dt><dd>{formatDateTime(selected.due_date)}</dd></div>
                <div><dt>Responsável</dt><dd>{(selected as { assigned_to?: { name?: string } }).assigned_to?.name || owner?.name || 'Sem responsável'}</dd></div>
                {selected.completed_at && <div><dt>Concluída em</dt><dd>{formatDateTime(selected.completed_at)}</dd></div>}
              </dl>
              {selected.description && <p className="deal-activity-description">{selected.description}</p>}
              {selected.status !== 'completed' && <Button variant="outline" size="sm" onClick={() => void complete(selected)}><Check className="mr-1 h-4 w-4" />Marcar como concluída</Button>}
            </>
          ) : (
            <div className="deal-stage-record">
              <header><h2>{viewStage?.name ?? 'Etapa'}</h2><em className={`deal-chip is-${viewState === 'current' ? 'current' : viewState === 'done' ? 'ok' : 'idle'}`}>{STATE_TITLE[viewState]}</em></header>
              {viewState === 'todo' ? (
                <p className="deal-record-lead">O negócio ainda não passou por esta etapa. {viewIndex > currentIndex ? 'As atividades previstas aparecem ao lado.' : ''}</p>
              ) : (
                <>
                  <h3>Registro da etapa</h3>
                  <ol className="deal-record-timeline">
                    <li>
                      <strong>Entrou</strong>
                      <span>{lastVisit?.enteredAt ? formatDateTime(lastVisit.enteredAt) : '—'}{lastVisit ? ` · ${lastVisit.movedBy ? `movido por ${lastVisit.movedBy}` : lastVisit.source ? `movido ${SOURCE_LABEL[lastVisit.source] ?? lastVisit.source}` : ''}` : ''}</span>
                    </li>
                    {viewState === 'done' && lastVisit?.leftAt && <li><strong>Saiu</strong><span>{formatDateTime(lastVisit.leftAt)}</span></li>}
                    <li><strong>{viewState === 'current' ? 'Está há' : 'Permaneceu'}</strong><span>{formatSpan(lastVisit?.enteredAt, lastVisit?.leftAt)}</span></li>
                    <li><strong>Atividades</strong><span>{stageTasks.length ? `${doneCount} de ${stageTasks.length} ${stageTasks.length === 1 ? 'concluída' : 'concluídas'}` : 'Nenhuma registrada'}</span></li>
                  </ol>
                </>
              )}
              <p className="deal-record-hint">Selecione uma atividade na lista para ver os detalhes.</p>
            </div>
          )}
          <footer>
            <Button onClick={() => setTab('conversations')}><MessageSquare className="mr-2 h-4 w-4" />Enviar mensagem</Button>
          </footer>
        </section>
      </div>
    </div>
  );
}
