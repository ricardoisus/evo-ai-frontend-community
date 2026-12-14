import api from '@/services/core/api';
import { extractData } from '@/utils/apiHelpers';

export type TriggerKind = 'ad' | 'first_message' | 'keyword';
export type Status = 'draft' | 'test' | 'active' | 'paused';
export type Outcome = string;
export type ActionItem = { type: string; stage_id?: string; labels?: string[]; url?: string; token?: string };
export type Actions = Record<Outcome, ActionItem[]>;
export type Reminder = { after_seconds: number; text: string };
export type AbandonWebhook = { url: string; token?: string; after_seconds?: number; signals_limit?: number };
export type AiTakeover = { closing_text: string; instructions?: string; model?: string; quiet_start?: number; quiet_end?: number; since?: string };
export type Settings = {
  reminders?: Reminder[]; invalid_reply_text?: string; invalid_max?: number; human_keywords?: string[];
  human_reply_text?: string; new_click_restarts?: boolean; idle_expiry?: boolean; abandon_webhook?: AbandonWebhook; ai_takeover?: AiTakeover;
};

export type Automation = {
  id: string; name: string; client: string | null; inbox_id: string; inbox_name: string | null; channel_type: string | null;
  trigger: { kind?: TriggerKind; keywords?: string[] }; priority: number; typebot_public_id: string | null; actions: Actions;
  wait_seconds: number; expiry_seconds: number; ai_handoff: boolean; test_numbers: string[]; settings?: Settings; status: Status;
  activated_at: string | null; lock_version: number; overlap: string[]; locked_fields: string[];
  stats: { open: number; done: number; human: number; stuck: number };
  cra_triage?: { entries_paused: boolean; open_sessions: number } | null;
};
export type ExistingFlow = { kind: string; name: string; inbox_id: string; inbox_name: string; enabled: boolean; editable: boolean };
export type InboxOption = { id: string; name: string; channel_type: string; note: string | null };
export type SessionRow = {
  id: string; conversation_id: string; state: string; result: string | null; answers_count: number; typed: boolean;
  created_at: string; updated_at: string; expires_at: string | null;
};
export type Input = Partial<Pick<Automation, 'name' | 'client' | 'inbox_id' | 'trigger' | 'priority' | 'typebot_public_id' | 'actions'
  | 'wait_seconds' | 'expiry_seconds' | 'ai_handoff' | 'test_numbers' | 'settings'>>;
export type Action = 'activate' | 'test' | 'pause' | 'duplicate';

export const automationsApi = {
  list: async () => extractData<{ automations: Automation[]; existing: ExistingFlow[] }>(await api.get('/automations')),
  inboxes: async () => extractData<InboxOption[]>(await api.get('/automations/inboxes')),
  save: async (input: Input, automation?: Automation) =>
    extractData<Automation>(automation
      ? await api.patch(`/automations/${automation.id}`, { ...input, lock_version: automation.lock_version })
      : await api.post('/automations', input)),
  act: async (automation: Automation, action: Action, options?: { replace_cra_triage?: boolean; resume_cra_triage?: boolean }) =>
    extractData<Automation>(await api.post(`/automations/${automation.id}/${action}`, options)),
  remove: async (automation: Automation) => api.delete(`/automations/${automation.id}`),
  sessions: async (automation: Automation) => extractData<SessionRow[]>(await api.get(`/automations/${automation.id}/sessions`)),
};
