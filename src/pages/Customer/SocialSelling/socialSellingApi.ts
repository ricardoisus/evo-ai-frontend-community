import api from '@/services/core/api';
import { extractData } from '@/utils/apiHelpers';

export type ProspectStatus =
  | 'pendente_triagem' | 'triado' | 'nao_abordar' | 'abordagem_manual' | 'verificando_envio' | 'abordado' | 'respondeu'
  | 'ganho' | 'perdido' | 'sem_janela' | 'ia_desativada' | 'pulado' | 'erro' | 'conversa_existente';

export type Origin = 'novo_seguidor' | 'seguidor_existente' | 'lista' | 'manual' | 'teste';

export type Situation =
  | 'fila' | 'manual' | 'abordados' | 'conversando' | 'conversa_existente' | 'ganhos' | 'perdidos' | 'outros';

export type OpeningChannel = 'api' | 'navegador' | 'manual';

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
  follower_sync_enabled: boolean;
  follower_sync_minutes: number;
  follower_full_read_hours: number;
  browser_openings_per_day: number;
  exclude_usernames: string[];
  /** Tela remota do navegador do homelab (noVNC atrás do Cloudflare Access), aberta por "Entrar na conta". */
  remote_login_url?: string | null;
  /** Comentário e Story com palavra-gatilho. Salvar exige o servidor que aceita estes campos (publicar o CRM antes da tela). */
  comment_trigger_enabled?: boolean;
  story_trigger_enabled?: boolean;
  comment_keywords?: string[];
  comment_only_usernames?: string[];
  comment_public_reply_enabled?: boolean;
  comment_public_replies?: string[];
  comment_private_reply?: string;
  comment_button_title?: string;
  diagnostic_reminder_hours?: number;
  diagnostic_reminder_text?: string;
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
  today: {
    openings: number; followups: number; limit_openings: number; limit_followups: number;
    browser_openings?: number; limit_browser_openings?: number;
  };
  by_status: Partial<Record<ProspectStatus, number>>;
  by_situation?: Partial<Record<Situation, number>>;
  by_origin?: Partial<Record<Origin, number>>;
  by_opening_channel?: Partial<Record<OpeningChannel, number>>;
  uncertain_openings?: number;
  funnel: { abordados: number; responderam: number; ganhos: number; perdidos: number; taxa_resposta: number };
};

export type BrowserSession = 'ok' | 'login_necessario' | 'bloqueada';

export type FollowerSyncResult =
  | 'sem_mudanca' | 'aguardando_fila' | 'lido' | 'importacao_inicial' | 'gateway_nao_configurado' | 'navegador_pausado'
  | 'navegador_bloqueado' | 'navegador_ocupado' | 'homelab_indisponivel' | 'erro' | 'leitura_parcial' | 'aguardando_releitura';

/** Por que a última leitura de seguidores ficou incompleta (o gateway devolve complete: false). */
export type FollowerPartialReason = 'teto_atingido' | 'paginacao_interrompida' | 'leitura_incompleta';

/** Estado do navegador do homelab e da leitura de seguidores (GET /connection). */
export type Connection = {
  /** Endereço (SOCIAL_SELLING_GATEWAY_URL, https) e token ficam só no servidor; url é null se ausente ou inválido. */
  gateway: { configured: boolean; url: string | null; url_set?: boolean; token_set: boolean; remote_login_url?: string | null };
  browser: {
    paused: boolean;
    motivo: string | null;
    motivo_text: string | null;
    manual_resume: boolean;
    session?: BrowserSession | null;
    account?: string | null;
    reachable?: boolean | null;
    busy?: boolean | null;
    checked_at?: string | null;
    gateway_checked_at?: string | null;
    last_error?: string | null;
    last_error_at?: string | null;
    paused_at?: string | null;
    resumed_at?: string | null;
    detail?: string | null;
    openings_today: number;
    openings_limit: number;
  };
  follower_sync: {
    enabled: boolean;
    running: boolean;
    last_check_at?: string | null;
    next_check_at?: string | null;
    last_count?: number | null;
    count_error?: string | null;
    last_full_read_at?: string | null;
    next_full_read_at?: string | null;
    last_full_read_count?: number | null;
    known_count?: number | null;
    pending_new?: number | null;
    queue_size?: number | null;
    last_imported?: number | null;
    total_imported?: number | null;
    imported_at?: string | null;
    last_result?: FollowerSyncResult | string | null;
    last_error?: string | null;
    last_error_at?: string | null;
    last_partial_read_at?: string | null;
    partial_reason?: FollowerPartialReason | string | null;
    partial_count?: number | null;
  };
  /** Conversas que já existem no Direct (quem já conversa nunca recebe primeira mensagem). */
  direct_sync?: {
    enabled: boolean;
    running: boolean;
    fresh: boolean;
    last_read_at?: string | null;
    last_complete_at?: string | null;
    count?: number | null;
    complete?: boolean | null;
    motivo?: string | null;
    marked?: number | null;
    total_known?: number | null;
    last_result?: string | null;
    last_error?: string | null;
    last_error_at?: string | null;
    next_at?: string | null;
  };
};

export type Overview = { settings: Settings; health: Health; stats: Stats; connection?: Connection };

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
  situation?: Situation | null;
  opening_channel?: OpeningChannel | null;
  opening_uncertain?: boolean;
  is_private?: boolean | null;
  followed_at?: string | null;
  lost_at?: string | null;
  lost_reason?: string | null;
  contact_id?: string | null;
  pipeline_item_id?: string | null;
  events?: ProspectEvent[];
  created_at: string;
  updated_at: string;
};

export type ProspectList = { data: Prospect[]; meta: { total: number; page: number; per_page: number } };
export type RunResult = { action: string; detail?: string; prospect_id?: string };
export type ProspectAction = 'retriage' | 'approve' | 'skip' | 'send_now' | 'mark_sent';
export type ProspectFilters = {
  status?: string; q?: string; origin?: string; situation?: string; opening_channel?: string; uncertain?: boolean;
  page?: number; per_page?: number;
};

const root = (inbox: string) => `/social_selling/${inbox}`;

export const socialSellingApi = {
  inboxes: async () => extractData<SocialInbox[]>(await api.get('/social_selling/inboxes')),
  overview: async (inbox: string) => extractData<Overview>(await api.get(root(inbox))),
  saveSettings: async (inbox: string, settings: Partial<Settings>) =>
    extractData<Overview>(await api.patch(root(inbox), { settings })),
  pause: async (inbox: string, reason: string) => extractData<Overview>(await api.post(`${root(inbox)}/pause`, { reason })),
  resume: async (inbox: string) => extractData<Overview>(await api.post(`${root(inbox)}/resume`)),
  run: async (inbox: string) => extractData<RunResult>(await api.post(`${root(inbox)}/run`)),
  prospects: async (inbox: string, params: ProspectFilters) =>
    (await api.get<ProspectList>(`${root(inbox)}/prospects`, { params })).data,
  lost: async (inbox: string, params: { origin?: string; page?: number; per_page?: number }) =>
    (await api.get<ProspectList>(`${root(inbox)}/lost`, { params })).data,
  connection: async (inbox: string) => extractData<Connection>(await api.get(`${root(inbox)}/connection`)),
  confirmConnection: async (inbox: string) => extractData<Connection>(await api.post(`${root(inbox)}/connection/confirm`)),
  syncFollowers: async (inbox: string) => extractData<Connection>(await api.post(`${root(inbox)}/followers/sync`)),
  syncDirect: async (inbox: string) => extractData<Connection>(await api.post(`${root(inbox)}/direct/sync`)),
  checkOpening: async (inbox: string, id: string, sent: boolean) =>
    extractData<Prospect>(await api.post(`${root(inbox)}/prospects/${id}/check_opening`, { sent })),
  /** Envia a abertura agora; meta.result.action = "abertura_agendada" quando sai pelo navegador em segundo plano. */
  sendNow: async (inbox: string, id: string, body: Record<string, unknown> = {}) => {
    const response = await api.post<{ data: Prospect; meta?: { result?: RunResult } }>(`${root(inbox)}/prospects/${id}/send_now`, body);
    return { prospect: response.data.data, result: response.data.meta?.result };
  },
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
