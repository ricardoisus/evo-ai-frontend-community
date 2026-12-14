// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Automations from './Automations';
import { automationsApi, type Automation } from './automationsApi';

let role = 'administrator';
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { role: { key: role } } }) }));
vi.mock('@/contexts/PermissionsContext', () => ({ usePermissions: () => ({ isReady: true, can: () => true }) }));
vi.mock('./automationsApi', () => ({
  automationsApi: { list: vi.fn(), inboxes: vi.fn(), save: vi.fn(), act: vi.fn(), remove: vi.fn(), sessions: vi.fn() },
}));

const base: Automation = {
  id: 'a1', name: 'Triagem CRA', client: 'cra', inbox_id: 'i1', inbox_name: 'CRA WhatsApp', channel_type: 'Channel::Whatsapp',
  trigger: { kind: 'ad' }, priority: 100, typebot_public_id: 'pub-1', actions: {}, wait_seconds: 600, expiry_seconds: 86400,
  ai_handoff: false, test_numbers: [], status: 'draft', activated_at: null, lock_version: 0, overlap: [], locked_fields: [],
  stats: { open: 0, done: 2, human: 1, stuck: 0 },
};

beforeEach(() => {
  role = 'administrator';
  vi.mocked(automationsApi.inboxes).mockResolvedValue([{ id: 'i1', name: 'CRA WhatsApp', channel_type: 'Channel::Whatsapp', note: null }]);
  vi.mocked(automationsApi.list).mockResolvedValue({ automations: [base], existing: [] });
  vi.mocked(automationsApi.sessions).mockResolvedValue([]);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('lists automations with status, counts and overlap warning', async () => {
  vi.mocked(automationsApi.list).mockResolvedValue({
    automations: [{ ...base, status: 'active', overlap: ['a2'], stats: { open: 3, done: 2, human: 1, stuck: 1 } }],
    existing: [{ kind: 'cra_triage', name: 'Triagem de anúncios (CRA)', inbox_id: 'i1', inbox_name: 'CRA WhatsApp', enabled: true, editable: false }],
  });
  render(<Automations />);
  expect(await screen.findByText('Ativa')).toBeInTheDocument();
  expect(screen.getByText(/3 abertas/)).toBeInTheDocument();
  expect(screen.getByText(/Sobreposição/)).toBeInTheDocument();
  expect(screen.getByText(/sessão\(ões\) parada/)).toBeInTheDocument();
  expect(screen.getByText('Triagem de anúncios (CRA)')).toBeInTheDocument();
});

it('shows the server error when activation is refused', async () => {
  vi.mocked(automationsApi.act).mockRejectedValue({ response: { data: { error: { message: 'Fluxo do Typebot obrigatório' } } } });
  render(<Automations />);
  fireEvent.click(await screen.findByRole('button', { name: /Abrir/ }));
  fireEvent.click(await screen.findByRole('button', { name: /Ativar/ }));
  await waitFor(() => expect(automationsApi.act).toHaveBeenCalledWith(base, 'activate'));
  expect(await screen.findByRole('alert')).toBeInTheDocument();
});

it('disables behavior fields on an active automation', async () => {
  const locked = ['inbox_id', 'trigger', 'typebot_public_id', 'actions', 'wait_seconds', 'expiry_seconds', 'ai_handoff'];
  vi.mocked(automationsApi.list).mockResolvedValue({ automations: [{ ...base, status: 'active', locked_fields: locked }], existing: [] });
  render(<Automations />);
  fireEvent.click(await screen.findByRole('button', { name: /Abrir/ }));
  expect(await screen.findByLabelText(/Fluxo do Typebot/)).toBeDisabled();
  expect(screen.getByLabelText('Nome')).not.toBeDisabled();
});

it('blocks non administrators', async () => {
  role = 'agent';
  render(<Automations />);
  expect(await screen.findByRole('alert')).toHaveTextContent('administradores');
  expect(automationsApi.list).not.toHaveBeenCalled();
});

it('shows_the_replace_option_only_for_the_cra_inbox', async () => {
  vi.mocked(automationsApi.list).mockResolvedValue({ automations: [base], existing: [] });
  const { unmount } = render(<Automations />);
  fireEvent.click(await screen.findByRole('button', { name: /Abrir/ }));
  await screen.findByRole('button', { name: /Ativar/ });
  expect(screen.queryByText(/Substitui a triagem fixa da CRA/)).not.toBeInTheDocument();
  unmount();
  vi.mocked(automationsApi.list).mockResolvedValue({ automations: [{ ...base, cra_triage: { entries_paused: false, open_sessions: 2 } }], existing: [] });
  vi.mocked(automationsApi.act).mockResolvedValue(base);
  render(<Automations />);
  fireEvent.click(await screen.findByRole('button', { name: /Abrir/ }));
  fireEvent.click(await screen.findByLabelText(/Substitui a triagem fixa da CRA/));
  fireEvent.click(screen.getByRole('button', { name: /Ativar/ }));
  await waitFor(() => expect(automationsApi.act).toHaveBeenCalledWith(expect.anything(), 'activate', { replace_cra_triage: true }));
});

it('keeps_actions_the_screen_does_not_edit_when_labels_change', async () => {
  vi.mocked(automationsApi.list).mockResolvedValue({
    automations: [{ ...base, actions: { qualificado: [{ type: 'cra_qualified' }], humano: [{ type: 'handoff_human' }] } }], existing: [],
  });
  vi.mocked(automationsApi.save).mockResolvedValue(base);
  render(<Automations />);
  fireEvent.click(await screen.findByRole('button', { name: /Abrir/ }));
  expect(await screen.findByText(/Qualificar na CRA/)).toBeInTheDocument();
  fireEvent.change(screen.getAllByLabelText(/Etiquetas/)[0], { target: { value: 'vip' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(automationsApi.save).toHaveBeenCalled());
  const sent = vi.mocked(automationsApi.save).mock.calls[0][0];
  expect(sent.actions?.qualificado).toEqual([{ type: 'cra_qualified' }, { type: 'add_labels', labels: ['vip'] }]);
  expect(sent.actions?.humano).toEqual([{ type: 'handoff_human' }]);
});

it('adds_a_result_with_a_webhook_and_conversation_settings', async () => {
  vi.mocked(automationsApi.save).mockResolvedValue(base);
  render(<Automations />);
  fireEvent.click(await screen.findByRole('button', { name: /Abrir/ }));
  fireEvent.change(await screen.findByPlaceholderText('cadastro'), { target: { value: 'Cadastro' } });
  fireEvent.click(screen.getByRole('button', { name: /Adicionar resultado/ }));
  const urls = await screen.findAllByLabelText(/Enviar cadastro para/);
  fireEvent.change(urls[urls.length - 1], { target: { value: 'https://n8n.example.com/hook' } });
  fireEvent.click(screen.getByRole('button', { name: /Adicionar retomada/ }));
  fireEvent.change(screen.getByLabelText(/Mensagem \(a pergunta atual/), { target: { value: 'Oi! Vamos continuar?' } });
  fireEvent.click(screen.getByLabelText(/Novo clique em anúncio/));
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(automationsApi.save).toHaveBeenCalled());
  const sent = vi.mocked(automationsApi.save).mock.calls[0][0];
  expect(sent.actions?.cadastro).toEqual([{ type: 'webhook', url: 'https://n8n.example.com/hook' }]);
  expect(sent.settings).toEqual({ reminders: [{ after_seconds: 7200, text: 'Oi! Vamos continuar?' }], new_click_restarts: true });
});

it('configures_the_abandon_notice_and_removes_it_when_the_url_is_cleared', async () => {
  vi.mocked(automationsApi.save).mockResolvedValue(base);
  render(<Automations />);
  fireEvent.click(await screen.findByRole('button', { name: /Abrir/ }));
  const url = await screen.findByLabelText(/Enviar aviso para/);
  fireEvent.change(url, { target: { value: 'https://n8n.example.com/abandono' } });
  fireEvent.change(screen.getAllByLabelText(/Token do webhook \(opcional\)/)[0], { target: { value: 'segredo' } });
  fireEvent.change(screen.getByLabelText(/Avisar depois de/), { target: { value: '13' } });
  fireEvent.change(screen.getByLabelText(/Sinais de confusão/), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(automationsApi.save).toHaveBeenCalledTimes(1));
  expect(vi.mocked(automationsApi.save).mock.calls[0][0].settings).toEqual({
    abandon_webhook: { url: 'https://n8n.example.com/abandono', token: 'segredo', after_seconds: 46800, signals_limit: 2 },
  });
  fireEvent.change(url, { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(automationsApi.save).toHaveBeenCalledTimes(2));
  expect(vi.mocked(automationsApi.save).mock.calls[1][0].settings).toEqual({});
});

it('configures_the_ai_takeover_with_reminders_in_minutes', async () => {
  vi.mocked(automationsApi.save).mockResolvedValue(base);
  render(<Automations />);
  fireEvent.click(await screen.findByRole('button', { name: /Abrir/ }));
  fireEvent.click(await screen.findByRole('button', { name: /Adicionar retomada/ }));
  fireEvent.change(screen.getByLabelText(/Depois de \(minutos\)/), { target: { value: '2' } });
  fireEvent.click(screen.getByLabelText(/passa a conversar com a IA/));
  fireEvent.change(screen.getByLabelText(/Mensagem \(\{pergunta\}/), { target: { value: 'Oi! {pergunta}' } });
  fireEvent.change(screen.getByLabelText(/Mensagem de encerramento/), { target: { value: 'Obrigado' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(automationsApi.save).toHaveBeenCalledTimes(1));
  expect(vi.mocked(automationsApi.save).mock.calls[0][0].settings).toEqual({
    reminders: [{ after_seconds: 120, text: 'Oi! {pergunta}' }],
    ai_takeover: { closing_text: 'Obrigado', quiet_start: 21, quiet_end: 8 },
  });
  fireEvent.click(screen.getByLabelText(/passa a conversar com a IA/));
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(automationsApi.save).toHaveBeenCalledTimes(2));
  expect(vi.mocked(automationsApi.save).mock.calls[1][0].settings).toEqual({ reminders: [{ after_seconds: 120, text: 'Oi! {pergunta}' }] });
});
