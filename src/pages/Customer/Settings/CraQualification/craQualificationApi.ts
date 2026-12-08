import api from '@/services/core/api';
import { extractData } from '@/utils/apiHelpers';

export type TextKey = 'welcome' | 'profile' | 'military_status' | 'diagnosis' | 'closing';
export type Texts = Record<TextKey, string>;
export type QualificationInbox = { id: string; name: string };
export type Stats = {
  total: number; qualified: number; stuck: number; last_session_at?: string | null;
  by_state: Record<string, number>; by_step: Record<string, number>;
};
export type Settings = {
  inbox_id: string; enabled: boolean; entries_paused?: boolean; since: string | null; texts: Texts; defaults: Texts; max_length: number; stats: Stats;
};

export const craQualificationApi = {
  inboxes: async () => extractData<QualificationInbox[]>(await api.get('/cra_qualification/inboxes')),
  show: async (inboxId: string) => extractData<Settings>(await api.get(`/cra_qualification/${inboxId}`)),
  update: async (inboxId: string, body: { enabled?: boolean; texts?: Partial<Texts> }) =>
    extractData<Settings>(await api.patch(`/cra_qualification/${inboxId}`, body)),
};
