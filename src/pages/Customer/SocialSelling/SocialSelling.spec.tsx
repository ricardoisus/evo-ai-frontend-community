// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import SocialSelling from './SocialSelling';
import { formatRelative, paragraphs, parseUsernames } from './labels';
import { socialSellingApi, type Overview, type Prospect } from './socialSellingApi';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { role: { key: 'administrator' } } }) }));
vi.mock('@/contexts/PermissionsContext', () => ({ usePermissions: () => ({ isReady: true, can: () => true }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('./socialSellingApi', () => ({
  socialSellingApi: {
    inboxes: vi.fn(), overview: vi.fn(), saveSettings: vi.fn(), pause: vi.fn(), resume: vi.fn(), run: vi.fn(),
    prospects: vi.fn(), prospect: vi.fn(), addProspects: vi.fn(), updateProspect: vi.fn(), action: vi.fn(), remove: vi.fn(),
  },
}));

const overview: Overview = {
  settings: {
    enabled: true, paused_reason: null, auto_approach: true, hours_start: 8, hours_end: 21, timezone: 'America/Sao_Paulo',
    max_openings_per_day: 15, max_followups_per_day: 30, followup_after_hours: 18, max_followups: 3,
    opening_interval_min: [3, 8], followup_interval_min: [5, 10],
    followup_messages: { 1: 'Retomando por aqui{nome}.\n\nHoje você trabalha com revendedoras?', 2: 'Dois', 3: 'Três' },
  },
  health: {
    graph_token: true, agent: { id: 'a1', name: 'Incon - Instagram' }, agent_key: true, in_business_hours: true,
    next_send_at: null, last_run_at: null, last_run_result: null, failure_watch: false,
  },
  stats: {
    today: { openings: 2, followups: 1, limit_openings: 15, limit_followups: 30 },
    by_status: { abordado: 3, respondeu: 1, abordagem_manual: 1 },
    funnel: { abordados: 4, responderam: 1, ganhos: 1, perdidos: 0, taxa_resposta: 0.25 },
  },
};

const prospect: Prospect = {
  id: 'p1', username: 'joias.da.ana', display_name: 'Ana', origin: 'novo_seguidor', status: 'abordagem_manual',
  decision: 'abordar', decision_reason: 'Marca de semijoias com grid cuidado', dossier: { classe: 'vende_com_revendedoras', gancho: 'Bio cita revendedoras' },
  profile_notes: null, opening_message: 'Oi, Ana!\n\nVi que sua bio fala em revenda.\n\nHoje você trabalha com revendedoras?',
  conversation_id: null, conversation_display_id: null, followups_sent: 0, max_followups: 3, next_followup_at: null,
  last_outgoing_at: null, last_incoming_at: null, window_open: false, window_closes_at: null, approached_at: null,
  outcome: null, pipeline_stage: null, error_code: null, events: [], created_at: '2026-12-09T20:00:00Z', updated_at: '2026-12-09T20:00:00Z',
};

beforeEach(() => {
  vi.mocked(socialSellingApi.inboxes).mockResolvedValue([{ id: 'ig', name: 'inconvendas', enabled: true, configured: true }]);
  vi.mocked(socialSellingApi.overview).mockResolvedValue(overview);
  vi.mocked(socialSellingApi.prospects).mockResolvedValue({ data: [prospect], meta: { total: 1, page: 1, per_page: 25 } });
});

afterEach(() => { cleanup(); vi.clearAllMocks(); window.localStorage.clear(); });

const renderPage = () => render(<MemoryRouter><SocialSelling /></MemoryRouter>);

it('shows state, KPIs and health alerts for the selected inbox', async () => {
  renderPage();
  expect(await screen.findByText('Ativo')).toBeInTheDocument();
  expect(screen.getByText('Taxa de resposta')).toBeInTheDocument();
  expect(screen.getByText('25%')).toBeInTheDocument();
  expect(screen.getByText('Vigia de falhas desligado')).toBeInTheDocument();
  expect(await screen.findByText('@joias.da.ana')).toBeInTheDocument();
  expect(socialSellingApi.overview).toHaveBeenCalledWith('ig');
});

it('filters contacts by status chip', async () => {
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: /Em conversa com a IA/ }));
  await waitFor(() => expect(socialSellingApi.prospects).toHaveBeenLastCalledWith('ig', expect.objectContaining({ status: 'respondeu', page: 1 })));
});

it('marks a manual approach as sent', async () => {
  vi.mocked(socialSellingApi.action).mockResolvedValue({ ...prospect, status: 'abordado' });
  renderPage();
  fireEvent.click(await screen.findByRole('tab', { name: /Enviar à mão/ }));
  fireEvent.click(await screen.findByRole('button', { name: /Marcar como enviado/ }));
  await waitFor(() => expect(socialSellingApi.action).toHaveBeenCalledWith('ig', 'p1', 'mark_sent'));
});

it('adds profiles with origin', async () => {
  vi.mocked(socialSellingApi.addProspects).mockResolvedValue({ created: [prospect], skipped: [] });
  renderPage();
  await screen.findByText('Ativo');
  fireEvent.click(screen.getByRole('button', { name: /Adicionar perfis/ }));
  fireEvent.change(await screen.findByLabelText('Perfis do Instagram'), { target: { value: '@Joias.da.Ana, instagram.com/outra.marca/' } });
  fireEvent.click(screen.getByRole('button', { name: 'Adicionar 2' }));
  await waitFor(() => expect(socialSellingApi.addProspects).toHaveBeenCalledWith('ig', {
    usernames: 'joias.da.ana\noutra.marca', origin: 'novo_seguidor', profile_notes: undefined,
  }));
});

it('validates settings before saving', async () => {
  renderPage();
  fireEvent.click(await screen.findByRole('tab', { name: /Configurações/ }));
  fireEvent.change(screen.getByLabelText('Início (h)'), { target: { value: '22' } });
  fireEvent.click(screen.getByRole('button', { name: /Salvar configurações/ }));
  expect(await screen.findByText(/início precisa ser antes do fim/)).toBeInTheDocument();
  expect(socialSellingApi.saveSettings).not.toHaveBeenCalled();
});

it('parses usernames and formats in Brasília time', () => {
  expect(parseUsernames('@A.b\n@a.b https://www.instagram.com/c_d?x=1 nope!')).toEqual(['a.b', 'c_d']);
  expect(paragraphs('Oi!\n\nTudo bem?\n\n')).toEqual(['Oi!', 'Tudo bem?']);
  expect(formatRelative('2026-12-10T01:30:00Z', new Date('2026-12-10T02:00:00Z'))).toBe('hoje 22:30');
});
