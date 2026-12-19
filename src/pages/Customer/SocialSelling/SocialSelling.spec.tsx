// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import SocialSelling from './SocialSelling';
import { EVENT, formatRelative, paragraphs, parseUsernames } from './labels';
import { socialSellingApi, type Connection, type Overview, type Prospect } from './socialSellingApi';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { role: { key: 'administrator' } } }) }));
vi.mock('@/contexts/PermissionsContext', () => ({ usePermissions: () => ({ isReady: true, can: () => true }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('./socialSellingApi', () => ({
  socialSellingApi: {
    inboxes: vi.fn(), overview: vi.fn(), saveSettings: vi.fn(), pause: vi.fn(), resume: vi.fn(), run: vi.fn(),
    prospects: vi.fn(), prospect: vi.fn(), addProspects: vi.fn(), updateProspect: vi.fn(), action: vi.fn(), remove: vi.fn(),
    lost: vi.fn(), connection: vi.fn(), confirmConnection: vi.fn(), syncFollowers: vi.fn(), syncDirect: vi.fn(), checkOpening: vi.fn(), sendNow: vi.fn(),
  },
}));

const overview: Overview = {
  settings: {
    enabled: true, paused_reason: null, auto_approach: true, hours_start: 8, hours_end: 21, timezone: 'America/Sao_Paulo',
    max_openings_per_day: 15, max_followups_per_day: 30, followup_after_hours: 18, max_followups: 3,
    opening_interval_min: [3, 8], followup_interval_min: [5, 10],
    followup_messages: { 1: 'Retomando por aqui{nome}.\n\nHoje você trabalha com revendedoras?', 2: 'Dois', 3: 'Três' },
    follower_sync_enabled: true, follower_sync_minutes: 10,
    follower_full_read_hours: 6, browser_openings_per_day: 30, exclude_usernames: ['time.incon'],
  },
  health: {
    graph_token: true, agent: { id: 'a1', name: 'Incon - Instagram' }, agent_key: true, in_business_hours: true,
    next_send_at: null, last_run_at: null, last_run_result: null, failure_watch: false,
  },
  stats: {
    today: { openings: 2, followups: 1, limit_openings: 15, limit_followups: 30, browser_openings: 3, limit_browser_openings: 30 },
    by_status: { abordado: 3, respondeu: 1, abordagem_manual: 1, nao_abordar: 2 },
    by_situation: { abordados: 3, conversando: 1, manual: 1, perdidos: 2 },
    by_origin: { novo_seguidor: 4, seguidor_existente: 3 },
    by_opening_channel: { api: 2, navegador: 1 },
    uncertain_openings: 1,
    funnel: { abordados: 4, responderam: 1, ganhos: 1, perdidos: 0, taxa_resposta: 0.25 },
  },
};

const connection: Connection = {
  gateway: { configured: true, url: 'https://ig-gateway.exemplo.com', url_set: true, token_set: true },
  browser: {
    paused: true, motivo: 'checkpoint', motivo_text: 'o Instagram pediu confirmação ("confirme que é você")', manual_resume: true,
    session: 'bloqueada', account: 'inconvendas', reachable: true, busy: false, checked_at: '2026-12-10T12:00:00Z',
    openings_today: 3, openings_limit: 30,
  },
  follower_sync: {
    enabled: true, running: false, known_count: 136, pending_new: 4, last_full_read_at: '2026-12-10T11:00:00Z',
    next_check_at: '2026-12-10T12:10:00Z', next_full_read_at: '2026-12-10T17:00:00Z', last_result: 'aguardando_fila',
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
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  vi.mocked(socialSellingApi.inboxes).mockResolvedValue([{ id: 'ig', name: 'inconvendas', enabled: true, configured: true }]);
  vi.mocked(socialSellingApi.overview).mockResolvedValue({ ...overview, connection });
  vi.mocked(socialSellingApi.prospects).mockResolvedValue({ data: [prospect], meta: { total: 1, page: 1, per_page: 25 } });
});

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks(); window.localStorage.clear(); });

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

it('filters contacts by situation, origin and uncertain sending', async () => {
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: /Em conversa/ }));
  await waitFor(() => expect(socialSellingApi.prospects).toHaveBeenLastCalledWith('ig', expect.objectContaining({ situation: 'conversando', page: 1 })));
  fireEvent.change(screen.getByLabelText('Filtrar por origem'), { target: { value: 'seguidor_existente' } });
  await waitFor(() => expect(socialSellingApi.prospects).toHaveBeenLastCalledWith('ig', expect.objectContaining({
    situation: 'conversando', origin: 'seguidor_existente',
  })));
  fireEvent.click(screen.getByRole('button', { name: /Envio incerto/ }));
  await waitFor(() => expect(socialSellingApi.prospects).toHaveBeenLastCalledWith('ig', expect.objectContaining({ uncertain: true })));
});

it('shows the connected account card and its actions', async () => {
  vi.mocked(socialSellingApi.overview).mockResolvedValue({
    ...overview, connection: { ...connection, gateway: { ...connection.gateway, remote_login_url: 'https://ig-login.exemplo.com' } },
  });
  vi.mocked(socialSellingApi.confirmConnection).mockResolvedValue({ ...connection, browser: { ...connection.browser, paused: false, session: 'ok' } });
  vi.mocked(socialSellingApi.syncFollowers).mockResolvedValue({ ...connection, follower_sync: { ...connection.follower_sync, running: true } });
  vi.mocked(socialSellingApi.connection).mockResolvedValue(connection);
  renderPage();
  const card = await screen.findByRole('region', { name: 'Conta conectada' });
  expect(card).toHaveTextContent('@inconvendas');
  expect(card).toHaveTextContent('Bloqueada');
  expect(card).toHaveTextContent('Motivo: o Instagram pediu confirmação');
  expect(card).toHaveTextContent('136 conhecidos');
  expect(card).toHaveTextContent('4 seguidores novos aguardando a fila esvaziar');
  expect(card).toHaveTextContent('3/30');
  expect(card).toHaveTextContent('quem ainda não tem conversa com a Incon espera na fila');
  expect(screen.getByRole('link', { name: /Entrar na conta/ })).toHaveAttribute('href', 'https://ig-login.exemplo.com');

  fireEvent.click(screen.getByRole('button', { name: /Atualizar estado/ }));
  await waitFor(() => expect(socialSellingApi.connection).toHaveBeenCalledWith('ig'));
  fireEvent.click(screen.getByRole('button', { name: /Ler seguidores agora/ }));
  await waitFor(() => expect(socialSellingApi.syncFollowers).toHaveBeenCalledWith('ig'));
  fireEvent.click(screen.getByRole('button', { name: /Já resolvi, retomar/ }));
  await waitFor(() => expect(socialSellingApi.confirmConnection).toHaveBeenCalledWith('ig'));
});

it('shows the Direct conversations read and filters "conversa em andamento"', async () => {
  const direct = {
    enabled: true, running: false, fresh: true, total_known: 33, last_read_at: '2026-12-10T12:00:00Z', last_result: 'lido', marked: 2,
  };
  vi.mocked(socialSellingApi.overview).mockResolvedValue({
    ...overview,
    stats: { ...overview.stats, by_situation: { ...overview.stats.by_situation, conversa_existente: 2 } },
    connection: { ...connection, direct_sync: direct },
  });
  vi.mocked(socialSellingApi.syncDirect).mockResolvedValue({ ...connection, direct_sync: { ...direct, running: true } });
  renderPage();
  const card = await screen.findByRole('region', { name: 'Conta conectada' });
  expect(card).toHaveTextContent('33 conversas conhecidas');
  expect(card).toHaveTextContent('Lista completa');
  expect(card).toHaveTextContent('2 tirados da fila (conversa em andamento)');
  fireEvent.click(screen.getByRole('button', { name: /Ler conversas do Direct/ }));
  await waitFor(() => expect(socialSellingApi.syncDirect).toHaveBeenCalledWith('ig'));

  fireEvent.click(screen.getByRole('button', { name: /Conversa em andamento/ }));
  await waitFor(() => expect(socialSellingApi.prospects).toHaveBeenLastCalledWith('ig', expect.objectContaining({
    situation: 'conversa_existente',
  })));
});

it('asks to set up the browser when the gateway is not configured', async () => {
  vi.mocked(socialSellingApi.overview).mockResolvedValue({
    ...overview,
    connection: { ...connection, gateway: { configured: false, url: null, url_set: false, token_set: false }, browser: { ...connection.browser, paused: false } },
  });
  renderPage();
  const card = await screen.findByRole('region', { name: 'Conta conectada' });
  expect(card).toHaveTextContent('Falta o endereço do navegador no servidor (SOCIAL_SELLING_GATEWAY_URL)');
  expect(screen.queryByRole('button', { name: /Ler seguidores agora/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Entrar na conta/ })).toBeDisabled();
});

it('shows the opening channel and checks an uncertain sending', async () => {
  const uncertain = { ...prospect, status: 'abordado' as const, opening_channel: 'navegador' as const, opening_uncertain: true };
  vi.mocked(socialSellingApi.prospects).mockResolvedValue({ data: [uncertain], meta: { total: 1, page: 1, per_page: 25 } });
  vi.mocked(socialSellingApi.checkOpening).mockResolvedValue({ ...uncertain, opening_uncertain: false });
  renderPage();
  const row = await screen.findByRole('row', { name: /Abrir @joias.da.ana/ });
  expect(row).toHaveTextContent('Navegador');
  expect(row).toHaveTextContent('Envio incerto');
  fireEvent.click(screen.getByRole('button', { name: 'Não saiu' }));
  await waitFor(() => expect(socialSellingApi.checkOpening).toHaveBeenCalledWith('ig', 'p1', false));
  expect(socialSellingApi.prospect).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Saiu' })).not.toBeInTheDocument());
});

it('lists lost contacts with reason and approaches anyway', async () => {
  const lost = { ...prospect, status: 'nao_abordar' as const, origin: 'seguidor_existente' as const, decision: 'nao_abordar' as const,
    lost_reason: 'Perfil pessoal, sem sinal de marca', lost_at: '2026-12-10T13:00:00Z' };
  vi.mocked(socialSellingApi.lost).mockResolvedValue({ data: [lost], meta: { total: 1, page: 1, per_page: 25 } });
  vi.mocked(socialSellingApi.action).mockResolvedValue({ ...lost, status: 'triado' });
  renderPage();
  fireEvent.click(await screen.findByRole('tab', { name: /Perdidos/ }));
  expect(await screen.findByText('Motivo: Perfil pessoal, sem sinal de marca')).toBeInTheDocument();
  expect(socialSellingApi.lost).toHaveBeenCalledWith('ig', expect.objectContaining({ page: 1 }));
  fireEvent.change(screen.getByLabelText('Filtrar perdidos por origem'), { target: { value: 'seguidor_existente' } });
  await waitFor(() => expect(socialSellingApi.lost).toHaveBeenLastCalledWith('ig', expect.objectContaining({ origin: 'seguidor_existente' })));
  fireEvent.click(await screen.findByRole('button', { name: /Abordar mesmo assim/ }));
  await waitFor(() => expect(socialSellingApi.action).toHaveBeenCalledWith('ig', 'p1', 'approve'));
  await waitFor(() => expect(screen.queryByText('Motivo: Perfil pessoal, sem sinal de marca')).not.toBeInTheDocument());
});

it('saves the homelab browser settings and the remote screen address', async () => {
  vi.mocked(socialSellingApi.saveSettings).mockImplementation(async (_inbox, settings) => ({ ...overview, settings: { ...overview.settings, ...settings } }));
  renderPage();
  fireEvent.click(await screen.findByRole('tab', { name: /Configurações/ }));
  fireEvent.change(screen.getByLabelText('Aberturas pelo navegador por dia'), { target: { value: '99' } });
  fireEvent.click(screen.getByRole('button', { name: /Salvar configurações/ }));
  expect(await screen.findByText(/aberturas pelo navegador por dia vão de 0 a 60/)).toBeInTheDocument();
  expect(socialSellingApi.saveSettings).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText('Aberturas pelo navegador por dia'), { target: { value: '20' } });
  fireEvent.change(screen.getByLabelText('Conferir seguidores a cada (min)'), { target: { value: '15' } });
  fireEvent.change(screen.getByLabelText('Contas que nunca devem ser abordadas'), { target: { value: '@time.incon, @Amiga.Loja' } });
  fireEvent.change(screen.getByLabelText('Endereço da tela remota'), { target: { value: 'http://ig-login.exemplo.com' } });
  fireEvent.click(screen.getByRole('button', { name: /Salvar configurações/ }));
  expect(await screen.findByText(/tela remota precisa começar com https/)).toBeInTheDocument();
  expect(socialSellingApi.saveSettings).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText('Endereço da tela remota'), { target: { value: ' https://ig-login.exemplo.com ' } });
  fireEvent.click(screen.getByRole('button', { name: /Salvar configurações/ }));
  await waitFor(() => expect(socialSellingApi.saveSettings).toHaveBeenCalledWith('ig', expect.objectContaining({
    follower_sync_enabled: true, follower_sync_minutes: 15,
    follower_full_read_hours: 6, browser_openings_per_day: 20, exclude_usernames: ['time.incon', 'amiga.loja'],
    remote_login_url: 'https://ig-login.exemplo.com',
  })));
  expect(window.localStorage.getItem('social-selling:remote-screen:ig')).toBeNull();
  expect(vi.mocked(socialSellingApi.saveSettings).mock.calls[0][1]).not.toHaveProperty('gateway_url');
});

it('shows the gateway address from the server, read-only, and flags an invalid one', async () => {
  vi.mocked(socialSellingApi.overview).mockResolvedValue({
    ...overview, connection: { ...connection, gateway: { configured: false, url: null, url_set: true, token_set: true } },
  });
  renderPage();
  const card = await screen.findByRole('region', { name: 'Conta conectada' });
  expect(card).toHaveTextContent('O endereço do navegador no servidor é inválido (use https://)');
  fireEvent.click(screen.getByRole('tab', { name: /Configurações/ }));
  expect(await screen.findByText(/endereço e o token do navegador ficam só no servidor/)).toBeInTheDocument();
  expect(screen.queryByLabelText('Endereço do navegador (gateway)')).not.toBeInTheDocument();
});

it('flags an incomplete followers read', async () => {
  vi.mocked(socialSellingApi.overview).mockResolvedValue({
    ...overview,
    connection: { ...connection, follower_sync: { ...connection.follower_sync, last_result: 'leitura_parcial', partial_reason: 'teto_atingido',
      partial_count: 5000, last_partial_read_at: '2026-12-10T12:00:00Z' } },
  });
  renderPage();
  const card = await screen.findByRole('region', { name: 'Conta conectada' });
  expect(card).toHaveTextContent('Leitura incompleta');
  expect(card).toHaveTextContent('5000 lidos; teto de seguidores por leitura atingido');
});

it('goes back a page when approving the last lost contact of the page', async () => {
  const lost = (id: string) => ({ ...prospect, id, username: `perdido.${id}`, status: 'nao_abordar' as const, lost_reason: 'Fora do perfil' });
  let approved = false;
  const total = () => (approved ? 25 : 26);
  vi.mocked(socialSellingApi.lost).mockImplementation(async (_inbox, params) => (params?.page === 2
    ? { data: approved ? [] : [lost('p26')], meta: { total: total(), page: 2, per_page: 25 } }
    : { data: Array.from({ length: 25 }, (_, i) => lost(`p${i}`)), meta: { total: total(), page: 1, per_page: 25 } }));
  vi.mocked(socialSellingApi.action).mockImplementation(async () => { approved = true; return { ...lost('p26'), status: 'triado' }; });
  renderPage();
  fireEvent.click(await screen.findByRole('tab', { name: /Perdidos/ }));
  await screen.findByText('@perdido.p0');
  fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }));
  await screen.findByText('@perdido.p26');
  fireEvent.click(screen.getByRole('button', { name: /Abordar mesmo assim/ }));
  await waitFor(() => expect(socialSellingApi.lost).toHaveBeenLastCalledWith('ig', expect.objectContaining({ page: 1 })));
  expect(await screen.findByText('@perdido.p0')).toBeInTheDocument();
  expect(screen.getByText('1 de 1')).toBeInTheDocument();
});

it('migrates the remote screen address kept only in this browser to the server', async () => {
  window.localStorage.setItem('social-selling:remote-screen:ig', 'https://ig-login.antigo.com');
  vi.mocked(socialSellingApi.saveSettings).mockImplementation(async (_inbox, settings) => ({ ...overview, settings: { ...overview.settings, ...settings } }));
  renderPage();
  // até ser salvo no servidor, o botão usa o endereço antigo
  await screen.findByRole('region', { name: 'Conta conectada' });
  expect(screen.getByRole('link', { name: /Entrar na conta/ })).toHaveAttribute('href', 'https://ig-login.antigo.com');

  fireEvent.click(screen.getByRole('tab', { name: /Configurações/ }));
  expect(await screen.findByLabelText('Endereço da tela remota')).toHaveValue('https://ig-login.antigo.com');
  expect(screen.getByText(/Trazido deste navegador/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Salvar configurações/ }));
  await waitFor(() => expect(socialSellingApi.saveSettings).toHaveBeenCalledWith('ig', expect.objectContaining({
    remote_login_url: 'https://ig-login.antigo.com',
  })));
  await waitFor(() => expect(window.localStorage.getItem('social-selling:remote-screen:ig')).toBeNull());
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
  expect(EVENT.seguiu).toBe('Seguiu a conta');
  expect(EVENT.envio_incerto).toBe('Envio incerto, conferir');
  expect(EVENT.abertura_navegador).toBe('Abertura enviada pelo navegador');
});

it('configures the comment and story triggers', async () => {
  const withTriggers: Overview = {
    ...overview,
    settings: {
      ...overview.settings, comment_trigger_enabled: true, story_trigger_enabled: false, comment_keywords: ['venda'],
      comment_only_usernames: [], comment_public_reply_enabled: true, comment_public_replies: ['Olha o Direct'],
      comment_private_reply: 'Oi{nome}!', comment_button_title: 'Liberar', diagnostic_reminder_hours: 2, diagnostic_reminder_text: 'Faltou pouco',
    },
  };
  vi.mocked(socialSellingApi.overview).mockResolvedValue(withTriggers);
  vi.mocked(socialSellingApi.saveSettings).mockImplementation(async (_inbox, settings) => ({ ...withTriggers, settings: { ...withTriggers.settings, ...settings } }));
  renderPage();
  fireEvent.click(await screen.findByRole('tab', { name: /Configurações/ }));

  fireEvent.change(screen.getByLabelText('Palavras-gatilho'), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: /Salvar configurações/ }));
  expect(await screen.findByText(/1 a 20 palavras-gatilho/)).toBeInTheDocument();
  expect(socialSellingApi.saveSettings).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText('Palavras-gatilho'), { target: { value: 'venda, vendas, ' } });
  expect(screen.getByLabelText('Palavras-gatilho')).toHaveValue('venda, vendas, ');
  fireEvent.click(screen.getByRole('switch', { name: 'Responder Stories com a palavra-gatilho' }));
  fireEvent.click(screen.getByRole('button', { name: /Salvar configurações/ }));
  await waitFor(() => expect(socialSellingApi.saveSettings).toHaveBeenCalledWith('ig', expect.objectContaining({
    comment_keywords: ['venda', 'vendas'], story_trigger_enabled: true, comment_trigger_enabled: true,
  })));
});

it('hides the trigger settings when the server does not send them', async () => {
  renderPage();
  fireEvent.click(await screen.findByRole('tab', { name: /Configurações/ }));
  expect(screen.queryByLabelText('Palavras-gatilho')).not.toBeInTheDocument();
});
