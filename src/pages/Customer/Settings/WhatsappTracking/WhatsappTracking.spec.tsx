// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@/i18n/config';
import i18n from '@/i18n/config';
import WhatsappTracking from './WhatsappTracking';
import { trackingApi, type Delivery, type Destination, type Rule } from './trackingApi';

const mocks = vi.hoisted(() => ({ role: 'administrator', toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('sonner', () => ({ toast: mocks.toast }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { role: { key: mocks.role } } }) }));
vi.mock('@/contexts/PermissionsContext', () => ({ usePermissions: () => ({ isReady: true, can: () => true }) }));
vi.mock('@/services/pipelines/pipelinesService', () => ({
  pipelinesService: {
    getPipelines: vi.fn(async () => ({ data: [{ id: 'p1', name: 'Comercial' }] })),
    getPipelineStages: vi.fn(async () => ({ data: [{ id: 's1', name: 'Entrada' }, { id: 's2', name: 'Pré-Qualificado' }] })),
  },
}));
vi.mock('./trackingApi', () => ({
  trackingApi: {
    inboxes: vi.fn(), rules: vi.fn(), destinations: vi.fn(), history: vi.fn(), saveRule: vi.fn(), action: vi.fn(),
    simulate: vi.fn(), saveDestination: vi.fn(), retry: vi.fn(),
  },
}));

const rule: Rule = {
  id: 'rule-1', name: 'CRA CTWA', active: false, published: null, lock_version: 3, publish_problems: [],
  draft: { trigger: 'message_received', frequency: 'contact', event_name: 'LeadSubmitted', destination_id: 'd1', mode: 'test' },
};
const destination: Destination = {
  id: 'd1', name: 'Mensagens', dataset_id: '999', channel: 'messaging', credential_configured: true,
};
const delivery: Delivery = {
  id: 'x1', event_id: 'abc123def456', event_name: 'Lead', dataset_id: '999', mode: 'observation', status: 'observed',
  created_at: '2026-11-28T15:00:05Z', event_time: '2026-11-28T14:59:00Z', origin: 'website', rule_name: 'CRA · Lead site',
  trigger: 'stage_entered', stage_name: 'Pré-Qualificado', attempt_count: 0, receipts: [], retryable: false,
};
const failure = (status: number, error: object) => ({ response: { status, data: { success: false, error } } });

const renderScreen = () => render(<MemoryRouter><Link to="/other">Sair do Tracking</Link><WhatsappTracking /></MemoryRouter>);

async function open(section?: string) {
  const user = userEvent.setup();
  renderScreen();
  await screen.findByRole('navigation', { name: 'Seções de Tracking' });
  if (section) await user.click(screen.getByRole('button', { name: section }));
  return user;
}

beforeEach(async () => {
  await i18n.changeLanguage('pt-BR');
  mocks.role = 'administrator';
  vi.mocked(trackingApi.inboxes).mockResolvedValue([{ id: 'cra', name: 'CRA', instance_name: 'CR Advogados' }]);
  vi.mocked(trackingApi.rules).mockResolvedValue({ data: [rule], meta: { runtime_mode: 'observation' } });
  vi.mocked(trackingApi.destinations).mockResolvedValue([destination]);
  vi.mocked(trackingApi.history).mockResolvedValue({ data: [], meta: { page: 1, per_page: 25, total_count: 0 } });
});

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('keeps the screen to administrators', () => {
  mocks.role = 'agent';
  renderScreen();
  expect(screen.getByRole('alert')).toHaveTextContent('disponível para administradores');
  expect(trackingApi.inboxes).not.toHaveBeenCalled();
});

it('selects the only inbox the module serves', async () => {
  await open();
  expect(screen.getByLabelText('Caixa de WhatsApp')).toHaveValue('cra');
  expect(trackingApi.rules).toHaveBeenCalledWith('cra');
});

it('explains when no inbox is served', async () => {
  vi.mocked(trackingApi.inboxes).mockResolvedValue([]);
  renderScreen();
  expect(await screen.findByText(/Nenhuma caixa atendida pelo Tracking/)).toBeInTheDocument();
});

it('shows one readable error with a retry instead of the server text', async () => {
  vi.mocked(trackingApi.rules).mockRejectedValueOnce(failure(500, { message: 'Internal Server Error' }));
  const user = userEvent.setup();
  renderScreen();

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Não foi possível carregar o Tracking');
  expect(screen.queryByText('Internal Server Error')).not.toBeInTheDocument();
  expect(screen.getAllByRole('alert')).toHaveLength(1);

  await user.click(within(alert).getByRole('button', { name: 'Tentar novamente' }));
  expect(await screen.findByText(/Captura em observação/)).toBeInTheDocument();
});

it('shows what each delivery came from, with the event ID and event time', async () => {
  vi.mocked(trackingApi.history).mockResolvedValue({ data: [delivery], meta: { page: 1, per_page: 25, total_count: 1 } });
  await open('Histórico');

  const item = await screen.findByRole('article');
  for (const text of ['abc123def456', 'Site', 'CRA · Lead site', 'Entrada em etapa', 'Pré-Qualificado', 'Mensagens', 'Observação']) {
    expect(within(item).getByText(text)).toBeInTheDocument();
  }
  expect(within(item).getByText(new Date(delivery.event_time!).toLocaleString('pt-BR'))).toBeInTheDocument();
});

it('keeps the history on screen when a new attempt is refused', async () => {
  const stuck = { ...delivery, status: 'configuration_error', retryable: true };
  vi.mocked(trackingApi.history).mockResolvedValue({ data: [stuck], meta: { page: 1, per_page: 25, total_count: 1 } });
  vi.mocked(trackingApi.retry).mockRejectedValue(failure(409, { code: 'conflict', message: 'x' }));
  const user = await open('Histórico');

  await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));

  await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith(expect.stringContaining('não aceita nova tentativa')));
  expect(screen.getByRole('article')).toBeInTheDocument();
});

it('keeps an open editor when reloading after a save fails', async () => {
  vi.mocked(trackingApi.saveRule).mockResolvedValue({ ...rule, lock_version: 4 });
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));
  vi.mocked(trackingApi.rules).mockRejectedValueOnce(failure(500, {}));
  await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o Tracking');
  expect(screen.getByLabelText('Nome')).toBeInTheDocument();
});

it('asks before discarding an unsaved rule', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));
  await user.type(screen.getByLabelText('Nome'), ' alterada');

  await user.click(screen.getByRole('button', { name: 'Voltar' }));
  expect(screen.getByLabelText('Nome')).toHaveValue('CRA CTWA alterada');
  await user.click(screen.getByRole('button', { name: 'Histórico' }));
  expect(screen.queryByLabelText('Nome')).not.toBeInTheDocument();
  expect(confirm).toHaveBeenCalledTimes(2);
  confirm.mockRestore();
});

it('warns that an observation-only rule sends nothing in a production inbox', async () => {
  vi.mocked(trackingApi.rules).mockResolvedValue({ data: [rule], meta: { runtime_mode: 'production' } });
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));
  expect(screen.getByText(/Esta regra só observa/)).toBeInTheDocument();
});

it('does not call every chat origin an ad, nor preselect missing fields', async () => {
  const old = { ...rule, draft: {} };
  vi.mocked(trackingApi.rules).mockResolvedValue({ data: [old], meta: { runtime_mode: 'observation' } });
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));

  expect(within(screen.getByLabelText('Origem')).getByRole('option', { name: 'Chat · sem clique no site (site ou anúncio)' })).toHaveValue('chat');
  for (const label of ['Gatilho', 'Frequência', 'Modo']) expect(screen.getByLabelText(label)).toHaveValue('');
});

it('filters history in the selected inbox', async () => {
  const user = await open('Histórico');
  await user.selectOptions(screen.getByLabelText('Status'), 'uncertain');
  await waitFor(() => expect(trackingApi.history).toHaveBeenCalledWith('cra', expect.objectContaining({ status: 'uncertain', page: 1 })));
});

it('simulates the example the operator describes, not the rule filters', async () => {
  vi.mocked(trackingApi.simulate).mockResolvedValue({ result: 'filter_mismatch' });
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));
  await user.selectOptions(screen.getByLabelText('Origem do exemplo'), 'website');
  await user.type(screen.getByLabelText('Texto sintético da mensagem'), 'Olá');
  await user.click(screen.getByRole('button', { name: 'Simular regra' }));

  expect(await screen.findByText('O exemplo não atende aos filtros da regra.')).toBeInTheDocument();
  expect(trackingApi.simulate).toHaveBeenCalledWith('cra', rule, { origin: 'website', text: 'Olá', confirmed: true });
});

it('offers only origins that happen', async () => {
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));
  const options = within(screen.getByLabelText('Origem')).getAllByRole('option').map(option => option.getAttribute('value'));
  expect(options).toEqual(['', 'website', 'ctwa', 'chat']);
});

it('saves a draft and confirms it', async () => {
  vi.mocked(trackingApi.saveRule).mockResolvedValue({ ...rule, lock_version: 4 });
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));
  await user.clear(screen.getByLabelText('Nome'));
  await user.type(screen.getByLabelText('Nome'), 'CRA anúncios');
  expect(screen.getByRole('button', { name: 'Publicar regra' })).toBeDisabled();
  expect(screen.getByText('Salve o rascunho antes de publicar.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));

  await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('Rascunho salvo.'));
  expect(trackingApi.saveRule).toHaveBeenCalledWith('cra', { name: 'CRA anúncios', draft: rule.draft }, rule);
});

it('names the fields the server refused', async () => {
  vi.mocked(trackingApi.saveRule).mockRejectedValue(failure(422, {
    code: 'VALIDATION_ERROR', message: 'Configuração inválida', details: ['Informe o nome da regra.'],
  }));
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));
  await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Informe o nome da regra.');
});

it('says why a saved rule cannot be published', async () => {
  const blocked = { ...rule, publish_problems: ['A origem Click to WhatsApp só envia para o dataset de mensagens.'] };
  vi.mocked(trackingApi.rules).mockResolvedValue({ data: [blocked], meta: { runtime_mode: 'observation' } });
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));

  expect(screen.getByRole('button', { name: 'Publicar regra' })).toBeDisabled();
  expect(screen.getByText(blocked.publish_problems[0])).toBeInTheDocument();
});

it('publishes and pauses only after confirmation', async () => {
  const published = { ...rule, active: true, published: rule.draft };
  vi.mocked(trackingApi.action).mockResolvedValue(published);
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));

  await user.click(screen.getByRole('button', { name: 'Publicar regra' }));
  expect(trackingApi.action).not.toHaveBeenCalled();
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Publicar' }));
  await waitFor(() => expect(trackingApi.action).toHaveBeenCalledWith('cra', rule, 'publish'));
  expect(mocks.toast.success).toHaveBeenCalledWith('Regra publicada.');

  await user.click(await screen.findByRole('button', { name: 'Pausar' }));
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Pausar regra' }));
  await waitFor(() => expect(trackingApi.action).toHaveBeenCalledWith('cra', published, 'pause'));
});

it('flags an active rule whose draft differs from what is published', async () => {
  const changed = { ...rule, active: true, published: { ...rule.draft, event_name: 'Lead' } };
  vi.mocked(trackingApi.rules).mockResolvedValue({ data: [changed], meta: { runtime_mode: 'observation' } });
  await open('Regras');
  expect(screen.getByText('Alterações não publicadas')).toBeInTheDocument();
});

it('warns that a production rule only records while the inbox observes', async () => {
  const production = { ...rule, draft: { ...rule.draft, mode: 'production' } };
  vi.mocked(trackingApi.rules).mockResolvedValue({ data: [production], meta: { runtime_mode: 'observation' } });
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));
  expect(screen.getByText(/Nada será enviado à Meta enquanto a caixa não estiver em produção/)).toBeInTheDocument();
});

it('offers to create the missing destination from the rule editor', async () => {
  vi.mocked(trackingApi.destinations).mockResolvedValue([]);
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));
  await user.click(screen.getByRole('button', { name: 'Criar destino' }));
  expect(screen.getByRole('heading', { name: 'Novo destino' })).toBeInTheDocument();
});

it('keeps the credential reference when editing a destination without typing it', async () => {
  vi.mocked(trackingApi.saveDestination).mockResolvedValue(destination);
  const user = await open('Destinos Meta');
  await user.click(screen.getByRole('button', { name: 'Editar destino Mensagens' }));
  expect(screen.getByText('Deixe em branco para manter a referência atual.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Salvar destino' }));

  await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('Destino salvo.'));
  expect(trackingApi.saveDestination).toHaveBeenCalledWith('cra', { name: 'Mensagens', dataset_id: undefined, credential_ref: undefined }, 'd1');
});

async function openRule() {
  const user = await open('Regras');
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));
  return user;
}
const history = (...data: Delivery[]) =>
  vi.mocked(trackingApi.history).mockResolvedValue({ data, meta: { page: 1, per_page: 25, total_count: data.length } });

it('offers a new attempt only when the API accepts it', async () => {
  history({ ...delivery, status: 'exhausted', retryable: false });
  await open('Histórico');
  await screen.findByRole('article');
  expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
});

it('keeps the list mounted while it refreshes after a new attempt', async () => {
  history({ ...delivery, status: 'configuration_error', retryable: true });
  vi.mocked(trackingApi.retry).mockResolvedValue({} as never);
  const user = await open('Histórico');
  const article = await screen.findByRole('article');
  vi.mocked(trackingApi.history).mockClear().mockReturnValue(new Promise(() => {}));
  await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

  await waitFor(() => expect(trackingApi.history).toHaveBeenCalledTimes(1));
  expect(article).toBeInTheDocument();
});

it('filters history by origin, event and period', async () => {
  const user = await open('Histórico');
  await user.selectOptions(screen.getByLabelText('Origem'), 'ctwa');
  await user.selectOptions(screen.getByLabelText('Evento'), 'QualifiedLead');
  fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-20' } });
  fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-21' } });

  await waitFor(() => expect(trackingApi.history).toHaveBeenLastCalledWith('cra', expect.objectContaining({
    origin: 'ctwa', event_name: 'QualifiedLead',
    from: new Date('2026-11-20T00:00:00').toISOString(), to: new Date('2026-11-21T23:59:59').toISOString(),
  })));
  await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
  await waitFor(() => expect(trackingApi.history).toHaveBeenLastCalledWith('cra', expect.objectContaining({ origin: undefined, from: undefined })));
});

it('ignores a period bound that is not a real date', async () => {
  const user = await open('Histórico');
  const [from, to] = [screen.getByLabelText('De'), screen.getByLabelText('Até')];
  await user.selectOptions(screen.getByLabelText('Status'), 'uncertain');
  for (const field of [from, to]) fireEvent.change(field, { target: { value: '20260-01-01' } });

  expect(from).toHaveValue('20260-01-01');
  expect(to).toHaveValue('20260-01-01');
  await waitFor(() => expect(trackingApi.history).toHaveBeenLastCalledWith('cra',
    expect.objectContaining({ status: 'uncertain', from: undefined, to: undefined })));
});

it('shows loading, not an empty history, when returning from a filter that failed', async () => {
  history(delivery);
  const user = await open('Histórico');
  await screen.findByRole('article');
  vi.mocked(trackingApi.history).mockRejectedValueOnce(failure(500, {}));
  await user.selectOptions(screen.getByLabelText('Status'), 'uncertain');
  await screen.findByRole('alert');

  vi.mocked(trackingApi.history).mockReturnValue(new Promise(() => {}));
  await user.selectOptions(screen.getByLabelText('Status'), '');
  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(screen.queryByText(i18n.t('whatsappTracking:history.empty'))).not.toBeInTheDocument();
});

it('copies the full event ID', async () => {
  history(delivery);
  const user = await open('Histórico');
  await user.click(await screen.findByRole('button', { name: 'Copiar ID do evento' }));
  expect(await navigator.clipboard.readText()).toBe(delivery.event_id);
  expect(mocks.toast.success).toHaveBeenCalledWith('ID copiado.');
});

it('shows in the overview when the capture last matched', async () => {
  const when = '2026-11-29T15:00:00Z';
  vi.mocked(trackingApi.rules).mockResolvedValue({ data: [rule], meta: { runtime_mode: 'observation', last_match_at: when } });
  await open();
  expect(screen.getByText(new Date(when).toLocaleString('pt-BR'))).toBeInTheDocument();
  expect(screen.getByText('Última correspondência')).toBeInTheDocument();
});

it('says when nothing has matched yet', async () => {
  vi.mocked(trackingApi.rules).mockResolvedValue({ data: [rule], meta: { runtime_mode: 'observation', last_match_at: null } });
  await open();
  expect(screen.getByText('Nenhuma ainda')).toBeInTheDocument();
});

it('summarises the latest deliveries in the overview and leads to the history', async () => {
  history(delivery);
  const user = await open();
  expect(await screen.findByText('Lead')).toBeInTheDocument();
  expect(screen.queryByText(delivery.event_id)).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Ver histórico completo' }));
  expect(await screen.findByText(delivery.event_id)).toBeInTheDocument();
});

it('counts in the singular and says what to do about a pending credential', async () => {
  vi.mocked(trackingApi.destinations).mockResolvedValue([destination, { ...destination, id: 'd2', name: 'Site', credential_configured: false }]);
  const user = await open();
  expect(screen.getByText('Destino com credencial')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Destinos Meta' }));
  expect(screen.getByText(/variável da referência não está definida no servidor/)).toBeInTheDocument();
});

it('offers the Meta event as a list with room for a custom name', async () => {
  vi.mocked(trackingApi.saveRule).mockResolvedValue(rule);
  const user = await openRule();
  const event = screen.getByLabelText('Evento Meta');
  expect(within(event).getAllByRole('option').map(option => option.textContent))
    .toEqual(['Selecione', 'Lead', 'LeadSubmitted', 'QualifiedLead', 'Outro nome…']);
  await user.selectOptions(event, 'custom');
  await user.type(screen.getByLabelText('Nome do evento personalizado'), 'Contrato');
  await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));

  expect(trackingApi.saveRule).toHaveBeenCalledWith('cra', expect.objectContaining({
    draft: expect.objectContaining({ event_name: 'Contrato' }),
  }), rule);
});

it('starts the simulation from the rule filters and names the ones that failed', async () => {
  const filtered = { ...rule, draft: { ...rule.draft, filters: { origin: 'website', message_type: 'text' } } };
  vi.mocked(trackingApi.rules).mockResolvedValue({ data: [filtered], meta: { runtime_mode: 'observation' } });
  vi.mocked(trackingApi.simulate).mockResolvedValue({ result: 'filter_mismatch', failed_filters: ['origin', 'message_type'] });
  const user = await openRule();
  expect(screen.getByLabelText('Origem do exemplo')).toHaveValue('website');
  expect(screen.getByLabelText('Tipo da mensagem de exemplo')).toHaveValue('text');
  await user.click(screen.getByRole('button', { name: 'Simular regra' }));

  expect(await screen.findByRole('status')).toHaveTextContent('Não atendeu: Origem, Tipo de mensagem.');
});

it('does not ask to discard after reloading a conflicted rule', async () => {
  const confirm = vi.spyOn(window, 'confirm');
  vi.mocked(trackingApi.saveRule).mockRejectedValue(failure(409, { code: 'conflict', message: 'x' }));
  const user = await openRule();
  await user.type(screen.getByLabelText('Nome'), ' alterada');
  await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
  await user.click(await screen.findByRole('button', { name: 'Atualizar lista' }));
  await user.click(screen.getByRole('button', { name: 'Histórico' }));

  expect(confirm).not.toHaveBeenCalled();
  confirm.mockRestore();
});

it('asks before changing inbox, leaving the page or reloading with unsaved edits', async () => {
  vi.mocked(trackingApi.inboxes).mockResolvedValue([
    { id: 'cra', name: 'CRA', instance_name: null }, { id: 'b', name: 'Outra', instance_name: null },
  ]);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  const user = userEvent.setup();
  renderScreen();
  await user.selectOptions(await screen.findByLabelText('Caixa de WhatsApp'), 'cra');
  await user.click(await screen.findByRole('button', { name: 'Regras' }));
  await user.click(screen.getByRole('button', { name: 'Abrir configuração de CRA CTWA' }));
  const unload = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  expect(unload()).toBe(false);
  await user.type(screen.getByLabelText('Nome'), ' alterada');

  await user.selectOptions(screen.getByLabelText('Caixa de WhatsApp'), 'b');
  expect(screen.getByLabelText('Caixa de WhatsApp')).toHaveValue('cra');
  await user.click(screen.getByRole('link', { name: 'Sair do Tracking' }));
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(unload()).toBe(true);
  expect(screen.getByLabelText('Nome')).toHaveValue('CRA CTWA alterada');
  confirm.mockRestore();
});

it('asks before discarding an edited destination', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  const user = await open('Destinos Meta');
  await user.click(screen.getByRole('button', { name: 'Editar destino Mensagens' }));
  await user.type(screen.getByLabelText('Nome'), ' novo');
  await user.click(screen.getByRole('button', { name: 'Voltar' }));
  await user.click(screen.getByRole('button', { name: 'Histórico' }));

  expect(confirm).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText('Nome')).toHaveValue('Mensagens novo');
  confirm.mockRestore();
});

it('has the screen translated in every language of the app', () => {
  const keys = (value: object, prefix = ''): string[] => Object.entries(value).flatMap(([key, item]) =>
    typeof item === 'string' ? [prefix + key] : keys(item as object, `${prefix}${key}.`));
  const base = i18n.getResourceBundle('pt-BR', 'whatsappTracking');
  for (const language of ['en', 'es', 'fr', 'it']) {
    const bundle = i18n.getResourceBundle(language, 'whatsappTracking');
    expect(keys(bundle).sort()).toEqual(keys(base).sort());
    expect(bundle.subtitle).not.toBe(base.subtitle);
  }
});
