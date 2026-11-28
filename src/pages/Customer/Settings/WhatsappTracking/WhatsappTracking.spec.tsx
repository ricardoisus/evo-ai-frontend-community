// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
  trigger: 'stage_entered', stage_name: 'Pré-Qualificado', attempt_count: 0, receipts: [],
};
const failure = (status: number, error: object) => ({ response: { status, data: { success: false, error } } });

async function open(section?: string) {
  const user = userEvent.setup();
  render(<WhatsappTracking />);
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
  render(<WhatsappTracking />);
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
  render(<WhatsappTracking />);
  expect(await screen.findByText(/Nenhuma caixa atendida pelo Tracking/)).toBeInTheDocument();
});

it('shows one readable error with a retry instead of the server text', async () => {
  vi.mocked(trackingApi.rules).mockRejectedValueOnce(failure(500, { message: 'Internal Server Error' }));
  const user = userEvent.setup();
  render(<WhatsappTracking />);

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
  const stuck = { ...delivery, status: 'configuration_error' };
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
