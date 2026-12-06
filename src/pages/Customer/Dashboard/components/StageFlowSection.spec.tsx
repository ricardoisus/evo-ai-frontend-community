import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StageFlowResponse } from '@/types/analytics/dashboard';
import StageFlowSection from './StageFlowSection';

const getStageFlow = vi.fn();
const getStageFlowItems = vi.fn();

vi.mock('@/services/dashboard/customerDashboardService', () => ({
  customerDashboardService: {
    getStageFlow: (...args: unknown[]) => getStageFlow(...args),
    getStageFlowItems: (...args: unknown[]) => getStageFlowItems(...args),
  },
}));

// Recharts não mede tamanho no jsdom; o que importa aqui é a matriz e o detalhe.
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});

const response: StageFlowResponse = {
  pipeline: { id: 'p1', name: 'CR Advogados' },
  timezone: 'America/Sao_Paulo',
  period: { since: 0, until: 0, days: 3 },
  days: ['2026-12-01', '2026-12-02', '2026-12-03'],
  stages: [
    { id: 's1', name: 'Novo lead', color: '#3b82f6', stage_type: 'active', position: 1, daily: [2, 0, 1], total: 3, previous_total: 1, current: 2 },
    { id: 's2', name: 'Qualificação', color: null, stage_type: 'active', position: 2, daily: [0, 4, 0], total: 4, previous_total: 0, current: 1 },
  ],
  day_totals: [2, 4, 1],
  total: 7,
  previous_total: 1,
  max_cell: 4,
};

const renderSection = () => render(
  <MemoryRouter>
    <StageFlowSection pipelines={[{ id: 'p1', name: 'CR Advogados' }]} initialPipelineId="p1" />
  </MemoryRouter>,
);

describe('StageFlowSection', () => {
  beforeEach(() => {
    getStageFlow.mockReset().mockResolvedValue(response);
    getStageFlowItems.mockReset().mockResolvedValue([
      { id: 'i1', title: 'Maria', moved_at: '2026-12-02T13:00:00Z', movement_type: 'manual', from_stage: 'Novo lead', current_stage: 'Qualificação', deal_status: 'open', owner: 'Ana', conversation_id: 'c1' },
    ]);
  });

  it('asks the API for the chosen pipeline and renders the stage x day matrix with totals', async () => {
    renderSection();

    const matrix = await screen.findByTestId('stage-flow-matrix');
    expect(getStageFlow).toHaveBeenCalledWith(expect.objectContaining({ pipeline_id: 'p1' }));
    expect(matrix).toHaveTextContent('Novo lead');
    expect(matrix).toHaveTextContent('Qualificação');
    expect(screen.getByLabelText('Qualificação, 02/12: 4 negócios')).toBeInTheDocument();
    expect(screen.getByTestId('stage-flow-total')).toHaveTextContent('7');
  });

  it('refetches with the selected period preset', async () => {
    renderSection();
    await screen.findByTestId('stage-flow-matrix');

    await userEvent.click(screen.getByRole('button', { name: '30 dias' }));

    await waitFor(() => expect(getStageFlow).toHaveBeenCalledTimes(2));
    const [params] = getStageFlow.mock.calls[1];
    expect(params.since < params.until).toBe(true);
  });

  it('lists the deals of a cell when it is clicked', async () => {
    renderSection();
    await screen.findByTestId('stage-flow-matrix');

    await userEvent.click(screen.getByLabelText('Qualificação, 02/12: 4 negócios'));

    const panel = await screen.findByTestId('stage-flow-cell-items');
    await waitFor(() => expect(panel).toHaveTextContent('Maria'));
    expect(getStageFlowItems).toHaveBeenCalledWith(expect.objectContaining({ stage_id: 's2', date: '2026-12-02', pipeline_id: 'p1' }));
    expect(panel).toHaveTextContent('Ana');
  });
});
