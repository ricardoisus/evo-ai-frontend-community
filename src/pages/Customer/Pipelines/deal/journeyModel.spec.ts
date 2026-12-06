import { describe, expect, it } from 'vitest';
import type { DealHistoryEvent, PipelineTask } from '@/types/analytics';
import { buildStageVisits, formatDueIn, formatSpan, stageState, tasksOfStage } from './journeyModel';

const move = (id: string, from: string, to: string, at: string, actor: string | null = 'Ana', source = 'manual'): DealHistoryEvent => ({
  id, action: 'stage_moved', source, changes: { previous: from, current: to }, metadata: {}, created_at: at, actor: actor ? { id: 'u', name: actor } : null,
});

describe('buildStageVisits', () => {
  it('puts a deal with no movements in its current stage since it entered the funnel', () => {
    const visits = buildStageVisits({ history: [], entered_at: 1788091200, created_at: '2026-08-30T10:00:00Z' }, 's1');
    expect(visits).toEqual([{ stageId: 's1', enteredAt: new Date(1788091200 * 1000).toISOString(), leftAt: null, movedBy: null, source: 'system' }]);
  });

  it('chains the movements into enter/leave windows with who moved', () => {
    const visits = buildStageVisits({
      history: [move('m2', 's2', 's3', '2026-11-03T10:00:00Z', null, 'automated'), move('m1', 's1', 's2', '2026-11-02T10:00:00Z')],
      created_at: '2026-11-01T10:00:00Z',
    }, 's3');
    expect(visits.map(v => [v.stageId, v.enteredAt, v.leftAt, v.movedBy])).toEqual([
      ['s1', '2026-11-01T10:00:00.000Z', '2026-11-02T10:00:00Z', null],
      ['s2', '2026-11-02T10:00:00Z', '2026-11-03T10:00:00Z', 'Ana'],
      ['s3', '2026-11-03T10:00:00Z', null, null],
    ]);
    expect(visits[2].source).toBe('automated');
  });
});

describe('stageState', () => {
  it('marks visited stages as done, even after moving backwards', () => {
    const visited = new Set(['s1', 's2', 's3']);
    expect(stageState(2, 1, visited, 's3')).toBe('done');
    expect(stageState(3, 1, visited, 's4')).toBe('todo');
    expect(stageState(1, 1, visited, 's2')).toBe('current');
  });
  it('falls back to position when there is no history', () => {
    expect(stageState(0, 2, new Set(), 's1')).toBe('done');
    expect(stageState(3, 2, new Set(), 's4')).toBe('todo');
  });
});

describe('tasksOfStage', () => {
  const task = (id: string, stage?: string) => ({ id, metadata: stage ? { stage_id: stage } : {} }) as unknown as PipelineTask;
  const tasks = [task('a', 's1'), task('b', 's2'), task('manual'), task('orphan', 'gone')];
  it('keeps template tasks in their stage and manual ones in the current stage', () => {
    expect(tasksOfStage(tasks, 's1', 's2', ['s1', 's2']).map(t => t.id)).toEqual(['a']);
    expect(tasksOfStage(tasks, 's2', 's2', ['s1', 's2']).map(t => t.id)).toEqual(['b', 'manual', 'orphan']);
  });
});

describe('formatters', () => {
  it('formats due offsets and spans in Portuguese', () => {
    expect(formatDueIn(0)).toBe('Na entrada');
    expect(formatDueIn(6)).toBe('Em 6 h');
    expect(formatDueIn(48)).toBe('Em 2 dias');
    expect(formatSpan('2026-11-01T10:00:00Z', '2026-11-01T10:30:00Z')).toBe('30 min');
    expect(formatSpan('2026-11-01T10:00:00Z', '2026-11-04T10:00:00Z')).toBe('3 dias');
  });
});
