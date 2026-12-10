import api from '@/services/core/api';
import { extractData } from '@/utils/apiHelpers';

export type ProspectStatus =
  | 'pendente_triagem' | 'triado' | 'nao_abordar' | 'abordagem_manual' | 'abordado' | 'respondeu'
  | 'ganho' | 'perdido' | 'sem_janela' | 'ia_desativada' | 'pulado' | 'erro';

export type Origin = 'novo_seguidor' | 'lista' | 'manual' | 'teste' | 'comentario';

export type SocialInbox = { id: string; name: string; enabled: boolean; configured: boolean };

export type Settings = {
  enabled: boolean;
  paused_reason: string | null;
  auto_approach: boolean;
  hours_start: number;
  hours_end: number;
  timezone: string;
  max_openings_per_day: number;
  max_followups_per_day: number;
  followup_after_hours: number;
  max_followups: number;
  opening_interval_min: [number, number];
  followup_interval_min: [number, number];
  followup_messages: Record<'1' | '2' | '3', string>;
};

export type Health = {
  graph_token: boolean;
  agent: { id: string; name: string } | null;
  agent_key: boolean;
  in_business_hours: boolean;
  next_send_at: string | null;
  last_run_at: string | null;
  last_run_result: { action: string; detail?: string } | null;
  failure_watch: boolean;
};

export type Stats = {
  today: { openings: number; followups: number; limit_openings: number; limit_followups: number };
  by_status: Partial<Record<ProspectStatus, number>>;
  funnel: { abordados: number; responderam: number; ganhos: number; perdidos: number; taxa_resposta: number };
};

export type Overview = { settings: Settings; health: Health; stats: Stats };

export type Dossier = {
  classe?: string; segmento?: string; sinais?: string[]; gancho?: string; confianca?: string;
  estagio_visual?: string; grid?: string; foto_perfil?: string; abordagem?: string; fonte?: string;
  bio?: string; seguidores?: number | null; profile_picture_url?: string | null;
};

export type ProspectEvent = { at: string; type: string; text: string };

export type Prospect = {
  id: string;
  username: string;
  display_name: string | null;
  origin: Origin;
  status: ProspectStatus;
  decision: 'abordar' | 'nao_abordar' | null;
  decision_reason: string | null;
  dossier: Dossier | null;
  profile_notes: string | null;
  opening_message: string | null;
  conversation_id: string | null;
  conversation_display_id: number | null;
  followups_sent: number;
  max_followups: number;
  next_followup_at: string | null;
  last_outgoing_at: string | null;
  last_incoming_at: string | null;
  window_open: boolean;
  window_closes_at: string | null;
  approached_at: string | null;
  outcome: string | null;
  pipeline_stage: string | null;
  error_code: string | null;
  events?: ProspectEvent[];
  created_at: string;
  updated_at: string;
};

export type ProspectList = { data: Prospect[]; meta: { total: number; page: number; per_page: number } };
export type RunResult = { action: string; detail?: string; prospect_id?: string };
export type ProspectAction = 'retriage' | 'approve' | 'skip' | 'send_now' | 'mark_sent';

const root = (inbox: string) => `/social_selling/${inbox}`;

export const socialSellingApi = {
  inboxes: async () => extractData<SocialInbox[]>(await api.get('/social_selling/inboxes')),
  overview: async (inbox: string) => extractData<Overview>(await api.get(root(inbox))),
  saveSettings: async (inbox: string, settings: Partial<Settings>) =>
    extractData<Overview>(await api.patch(root(inbox), { settings })),
  pause: async (inbox: string, reason: string) => extractData<Overview>(await api.post(`${root(inbox)}/pause`, { reason })),
  resume: async (inbox: string) => extractData<Overview>(await api.post(`${root(inbox)}/resume`)),
  run: async (inbox: string) => extractData<RunResult>(await api.post(`${root(inbox)}/run`)),
  prospects: async (inbox: string, params: { status?: string; q?: string; page?: number; per_page?: number }) =>
    (await api.get<ProspectList>(`${root(inbox)}/prospects`, { params })).data,
  prospect: async (inbox: string, id: string) => extractData<Prospect>(await api.get(`${root(inbox)}/prospects/${id}`)),
  addProspects: async (inbox: string, input: { usernames: string; origin: Origin; profile_notes?: string }) =>
    extractData<{ created: Prospect[]; skipped: Array<{ username: string; reason: string }> }>(
      await api.post(`${root(inbox)}/prospects`, input),
    ),
  updateProspect: async (inbox: string, id: string, input: Partial<Pick<Prospect, 'opening_message' | 'profile_notes' | 'display_name'>>) =>
    extractData<Prospect>(await api.patch(`${root(inbox)}/prospects/${id}`, input)),
  action: async (inbox: string, id: string, action: ProspectAction, body: Record<string, unknown> = {}) =>
    extractData<Prospect>(await api.post(`${root(inbox)}/prospects/${id}/${action}`, body)),
  remove: async (inbox: string, id: string) => api.delete(`${root(inbox)}/prospects/${id}`),
};
