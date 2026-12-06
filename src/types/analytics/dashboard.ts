export interface CustomerDashboardParams {
  pipeline_id?: string;
  team_id?: string;
  inbox_id?: string;
  user_id?: string;
  // Datas locais (YYYY-MM-DD, fuso America/Sao_Paulo) ou unix; o backend delimita os dias em São Paulo.
  since?: number | string;
  until?: number | string;
}

export interface CustomerDashboardPeriod {
  since: number;
  until: number;
  days: number;
}

export interface CustomerDashboardStats {
  total_conversations: number;
  open_conversations: number;
  pending_conversations: number;
  unattended_conversations: number;
  unassigned_conversations: number;
  incoming_messages_count: number;
  outgoing_messages_count: number;
  avg_first_response_time_seconds: number;
  avg_resolution_time_seconds: number;
}

export interface CustomerDashboardFollowUps {
  sent: number;
  pending: number;
  overdue: number;
}

export interface CustomerDashboardCsat {
  total_responses: number;
  avg_rating: number;
  positive_rate: number;
  negative_rate: number;
  neutral_rate: number;
  rating_breakdown: Array<{
    rating: number;
    count: number;
    percentage: number;
  }>;
}

export interface CustomerDashboardPipelineStage {
  id: string | null;
  name: string;
  count: number;
  value: number;
}

export interface CustomerDashboardPipeline {
  total: number;
  total_value: number;
  stages: CustomerDashboardPipelineStage[];
}

export interface CustomerDashboardChannel {
  id: string | null;
  name: string;
  conversations: number;
  percentage: number;
  value: number;
}

export interface CustomerDashboardAgent {
  id: string;
  name: string;
  conversations: number;
  percentage: number;
  avg_first_response_time_seconds: number;
  availability_status: string;
}

export interface CustomerDashboardAiAgent {
  id: string;
  name: string;
  messages: number;
  conversations: number;
  percentage: number;
}

export interface CustomerDashboardTrends {
  conversations_daily: Array<{ name: string; date?: string; value: number }>;
  response_time_daily: Array<{ name: string; date?: string; value: number | null }>;
  operation_heatmap: {
    timezone: string;
    days: Array<{ day_index: number; day_label: string; date: string; weekday_index: number; weekday_label: string }>;
    hours: number[];
    cells: Array<{ day_index: number; day_label: string; date: string; hour: number; conversations: number }>;
    max_value: number;
    peak_slot: { day_index: number; day_label: string; date: string | null; hour: number; conversations: number };
    peak_day_of_week: { day_index: number; day_label: string; conversations: number };
    peak_hour: { hour: number; conversations: number };
  };
  peak_day_in_period: {
    date: string | null;
    conversations: number;
  };
}

export interface CustomerDashboardCapabilities {
  has_recovery_metrics: boolean;
  has_ai_contribution_metrics: boolean;
  has_ai_vs_human_response_split: boolean;
}

export interface CustomerDashboardAiVsHuman {
  ai_messages_count: number;
  human_messages_count: number;
  ai_messages_share: number;
  human_messages_share: number;
  ai_conversations_count: number;
  human_conversations_count: number;
  avg_first_response_time_ai_seconds: number;
  avg_first_response_time_human_seconds: number;
}

export interface FunnelSourceCount { name: string; count: number }
export interface FunnelDaySummary { date: string; count: number; by_source: FunnelSourceCount[] }
export interface FunnelDailyRow { date: string; total: number; by_source: FunnelSourceCount[] }
export interface FunnelPeriodKpis {
  new_leads: number;
  won: number;
  lost: number;
  won_value: number;
  conversion_rate: number;
  avg_cycle_days: number;
  open_value: number;
  open_deals: number;
}
export type FunnelPreviousPeriodKpis = Omit<FunnelPeriodKpis, 'open_value' | 'open_deals'>;
export interface FunnelStageRow {
  id: string;
  name: string;
  color: string;
  stage_type: string;
  entered: number;
  current: number;
  needs_follow_up: number;
}
export interface FunnelOwnerRow { id: string | null; name: string; open: number; won: number; lost: number }
export interface CustomerDashboardFunnel {
  today: FunnelDaySummary;
  yesterday: FunnelDaySummary;
  daily: FunnelDailyRow[];
  period: FunnelPeriodKpis;
  previous_period: FunnelPreviousPeriodKpis;
  stages_pipeline?: { id: string; name: string } | null;
  stages: FunnelStageRow[];
  owners: FunnelOwnerRow[];
  needs_follow_up: number;
  overdue_tasks: number;
}

export interface CustomerDashboardResponse {
  funnel?: CustomerDashboardFunnel;
  period: CustomerDashboardPeriod;
  filters: {
    pipeline_id?: string;
    team_id?: string;
    inbox_id?: string;
    user_id?: string;
  };
  stats: CustomerDashboardStats;
  csat: CustomerDashboardCsat;
  ai_vs_human: CustomerDashboardAiVsHuman;
  follow_ups: CustomerDashboardFollowUps;
  pipeline: CustomerDashboardPipeline;
  channels: CustomerDashboardChannel[];
  agents: CustomerDashboardAgent[];
  ai_agents: CustomerDashboardAiAgent[];
  trends: CustomerDashboardTrends;
  capabilities: CustomerDashboardCapabilities;
}

export interface StageFlowParams {
  pipeline_id?: string;
  team_id?: string;
  inbox_id?: string;
  user_id?: string;
  since?: string;
  until?: string;
}

export interface StageFlowStageRow {
  id: string;
  name: string;
  color: string | null;
  stage_type: string;
  position: number;
  /** Negócios que entraram na etapa em cada dia de `days` (mesmo índice). */
  daily: number[];
  total: number;
  previous_total: number;
  /** Negócios abertos na etapa agora. */
  current: number;
}

export interface StageFlowResponse {
  pipeline: { id: string; name: string } | null;
  timezone: string;
  period: { since: number; until: number; days: number } | null;
  days: string[];
  stages: StageFlowStageRow[];
  day_totals: number[];
  total: number;
  previous_total: number;
  max_cell: number;
}

export interface StageFlowItem {
  id: string;
  title: string;
  moved_at: string;
  movement_type: string;
  from_stage: string | null;
  current_stage: string | null;
  deal_status: string;
  owner: string | null;
  conversation_id: string | null;
}
