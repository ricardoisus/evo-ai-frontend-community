import type { BrowserSession, OpeningChannel, Origin, ProspectStatus, Situation } from './socialSellingApi';

export const TIMEZONE = 'America/Sao_Paulo';

type Tone = 'neutral' | 'info' | 'progress' | 'success' | 'warning' | 'danger' | 'muted';

export const STATUS: Record<ProspectStatus, { label: string; hint: string; tone: Tone }> = {
  pendente_triagem: { label: 'Na triagem', hint: 'O perfil ainda vai ser analisado.', tone: 'neutral' },
  triado: { label: 'Pronto para abordar', hint: 'Aprovado na triagem; entra no próximo envio.', tone: 'info' },
  nao_abordar: { label: 'Fora do perfil', hint: 'A triagem decidiu não abordar.', tone: 'muted' },
  abordagem_manual: { label: 'Enviar à mão', hint: 'A API só alcança quem já escreveu para a Incon.', tone: 'warning' },
  verificando_envio: { label: 'Conferindo envio', hint: 'A abertura está saindo pelo navegador do homelab ou sendo conferida.', tone: 'progress' },
  abordado: { label: 'Aguardando resposta', hint: 'Abertura enviada; follow-ups automáticos se não responder.', tone: 'progress' },
  respondeu: { label: 'Em conversa com a IA', hint: 'A pessoa respondeu e o agente conduz a conversa.', tone: 'progress' },
  ganho: { label: 'Passou o contato', hint: 'Lead entregue ao time comercial.', tone: 'success' },
  perdido: { label: 'Perdido', hint: 'Recusou ou não respondeu aos follow-ups.', tone: 'danger' },
  sem_janela: { label: 'Janela de 24 h fechada', hint: 'A Meta só permite mensagem até 24 h após a última da pessoa.', tone: 'warning' },
  ia_desativada: { label: 'IA desativada', hint: 'Um humano assume; remova a etiqueta ia-desativada para reativar.', tone: 'danger' },
  pulado: { label: 'Pulado', hint: 'Removido da fila manualmente.', tone: 'muted' },
  erro: { label: 'Erro', hint: 'O envio falhou; veja o código.', tone: 'danger' },
  conversa_existente: {
    label: 'Conversa em andamento',
    hint: 'Já conversa com a conta (Direct ou Evo): nenhuma primeira mensagem; o agente segue com o histórico.',
    tone: 'progress',
  },
};

export const STATUS_ORDER: ProspectStatus[] = [
  'pendente_triagem', 'triado', 'abordagem_manual', 'verificando_envio', 'abordado', 'respondeu', 'conversa_existente', 'ganho',
  'perdido', 'sem_janela', 'ia_desativada', 'nao_abordar', 'pulado', 'erro',
];

export const TONE_CLASS: Record<Tone, string> = {
  neutral: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 ring-slate-500/25',
  info: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 ring-sky-500/25',
  progress: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 ring-violet-500/25',
  success: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-emerald-500/25',
  warning: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 ring-amber-500/30',
  danger: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 ring-rose-500/25',
  muted: 'bg-muted text-muted-foreground ring-border',
};

export const TONE_DOT: Record<Tone, string> = {
  neutral: 'bg-slate-400', info: 'bg-sky-500', progress: 'bg-violet-500', success: 'bg-emerald-500',
  warning: 'bg-amber-500', danger: 'bg-rose-500', muted: 'bg-muted-foreground/50',
};

export const ORIGIN: Record<Origin, string> = {
  novo_seguidor: 'Seguidor novo',
  seguidor_existente: 'Seguidor antigo',
  lista: 'Lista selecionada',
  manual: 'Manual',
  teste: 'Teste (simulação)',
};

export const ORIGIN_ORDER: Origin[] = ['novo_seguidor', 'seguidor_existente', 'lista', 'manual', 'teste'];

export const SITUATION: Record<Situation, { label: string; hint: string }> = {
  fila: { label: 'Na fila', hint: 'Esperando triagem ou abertura.' },
  manual: { label: 'Enviar à mão', hint: 'A abertura precisa ser enviada por você no Instagram.' },
  abordados: { label: 'Aguardando resposta', hint: 'Abertura enviada; a pessoa ainda não respondeu.' },
  conversando: { label: 'Em conversa', hint: 'A pessoa respondeu e a IA conduz a conversa.' },
  conversa_existente: {
    label: 'Conversa em andamento',
    hint: 'Já conversavam antes (Direct ou Evo): sem primeira mensagem; o agente segue com o histórico.',
  },
  ganhos: { label: 'Passaram o contato', hint: 'Lead entregue ao time comercial.' },
  perdidos: { label: 'Perdidos', hint: 'Fora do perfil ou perdidos depois.' },
  outros: { label: 'Outros', hint: 'Pulados, com erro ou com a IA desligada.' },
};

export const SITUATION_ORDER: Situation[] = [
  'fila', 'manual', 'abordados', 'conversando', 'conversa_existente', 'ganhos', 'perdidos', 'outros',
];

/** Resultado da última leitura das conversas do Direct. */
export const DIRECT_RESULT: Record<string, string> = {
  lido: 'Lista completa',
  leitura_parcial: 'Lista incompleta (nova tentativa em 1 h)',
  navegador_ocupado: 'Navegador ocupado; tenta de novo em instantes',
  navegador_bloqueado: 'Sessão do Instagram bloqueada',
  navegador_pausado: 'Navegador pausado',
  homelab_indisponivel: 'Homelab fora do ar',
  erro: 'Falhou; tenta de novo em 10 min',
};

/** Por onde a abertura saiu. */
export const OPENING_CHANNEL: Record<OpeningChannel, string> = {
  api: 'API',
  navegador: 'Navegador',
  manual: 'À mão',
};

export const SESSION: Record<BrowserSession, { label: string; tone: Tone }> = {
  ok: { label: 'Conectada', tone: 'success' },
  login_necessario: { label: 'Precisa entrar na conta', tone: 'warning' },
  bloqueada: { label: 'Bloqueada', tone: 'danger' },
};

/** Resultado da última leitura de seguidores. */
export const FOLLOWER_RESULT: Record<string, string> = {
  sem_mudanca: 'Nenhum seguidor novo',
  aguardando_fila: 'Seguidores novos esperando a fila esvaziar',
  lido: 'Lista de seguidores lida',
  importacao_inicial: 'Seguidores antigos importados',
  gateway_nao_configurado: 'Navegador do homelab não configurado',
  navegador_pausado: 'Navegador pausado',
  navegador_bloqueado: 'Instagram bloqueou o navegador',
  navegador_ocupado: 'Navegador ocupado; tenta de novo em seguida',
  homelab_indisponivel: 'Homelab fora do ar',
  erro: 'Erro na leitura',
  leitura_parcial: 'Leitura incompleta; a importação só conclui com a lista inteira',
  aguardando_releitura: 'Leitura anterior incompleta; nova tentativa em até 1 h',
};

export const FOLLOWER_PARTIAL: Record<string, string> = {
  teto_atingido: 'teto de seguidores por leitura atingido',
  paginacao_interrompida: 'a lista parou de carregar antes do fim',
  leitura_incompleta: 'a lista não veio inteira',
};

/** Tipos de evento da linha do tempo do contato. */
export const EVENT: Record<string, string> = {
  criado: 'Adicionado',
  triagem: 'Triagem',
  aprovado: 'Aprovado',
  editado: 'Editado',
  pulado: 'Pulado',
  abertura: 'Abertura enviada',
  followup: 'Follow-up enviado',
  manual: 'Enviar à mão',
  respondeu: 'Respondeu',
  janela: 'Janela de 24 h',
  sem_janela: 'Janela de 24 h fechada',
  ia_desativada: 'IA desativada',
  perdido: 'Perdido',
  ganho: 'Passou o contato',
  erro: 'Erro',
  seguiu: 'Seguiu a conta',
  seguidor_existente: 'Já seguia a conta',
  perfil_navegador: 'Perfil lido pelo navegador',
  abertura_navegador: 'Abertura enviada pelo navegador',
  envio_incerto: 'Envio incerto, conferir',
  verificando_envio: 'Conferindo o envio',
  navegador_bloqueado: 'Navegador bloqueado',
  agendado: 'Abertura agendada',
  eco: 'Mensagem confirmada no Direct',
  abertura_registrada: 'Abertura registrada na conversa',
  conferido: 'Envio conferido',
  excluido: 'Conta excluída: não abordar',
};

export const CLASSE: Record<string, string> = {
  vende_com_revendedoras: 'Vende com revendedoras',
  vende_sem_revenda: 'Vende, sem revenda',
  nao_vende: 'Não vende',
  inconclusivo: 'Inconclusivo',
};

export const FONTE: Record<string, string> = {
  business_discovery: 'API do Instagram',
  navegador: 'Navegador',
  sem_dados: 'Sem dados públicos',
  descricao_manual: 'Descrição manual',
  'graph+descricao': 'API do Instagram + descrição',
  simulacao: 'Simulação (só a descrição)',
};

export const ACTION_LABEL: Record<string, string> = {
  parado: 'Pausado',
  pausado: 'Pausado',
  desligado: 'Desligado nesta caixa',
  ocupado: 'Outro passo em andamento',
  ja_abordado: 'Contato já abordado',
  fora_do_horario: 'Fora do horário',
  aguardando_intervalo: 'Aguardando intervalo entre envios',
  nada_a_fazer: 'Nada a fazer',
  triagem: 'Perfil triado',
  abertura: 'Abertura enviada',
  followup: 'Follow-up enviado',
  abordagem_manual: 'Enviado para a fila manual',
  limite_diario_aberturas: 'Limite diário de aberturas atingido',
  limite_diario: 'Limite diário atingido',
  sem_janela: 'Janela de 24 h fechada',
  ia_desativada: 'IA desativada na conversa',
  abertura_agendada: 'Abertura pelo navegador agendada',
  aguardando_navegador: 'Aguardando a vez do navegador',
  verificando_envio: 'Conferindo um envio pelo navegador',
  navegador_ocupado: 'Navegador ocupado',
  navegador_indisponivel: 'Homelab fora do ar',
  navegador_bloqueado: 'Navegador bloqueado',
  erro: 'Erro',
};

const dateTime = new Intl.DateTimeFormat('pt-BR', { timeZone: TIMEZONE, dateStyle: 'short', timeStyle: 'short' });
const timeOnly = new Intl.DateTimeFormat('pt-BR', { timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit' });
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE });

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : dateTime.format(date);
}

/** "hoje 14:32", "ontem 09:10" ou data curta, sempre no horário de Brasília. */
export function formatRelative(value?: string | null, now = new Date()): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const today = dayKey.format(now);
  const yesterday = dayKey.format(new Date(now.getTime() - 86_400_000));
  const day = dayKey.format(date);
  if (day === today) return `hoje ${timeOnly.format(date)}`;
  if (day === yesterday) return `ontem ${timeOnly.format(date)}`;
  return dateTime.format(date);
}

export function formatPercent(value: number): string {
  return `${Math.round((Number.isFinite(value) ? value : 0) * 100)}%`;
}

export function paragraphs(text?: string | null): string[] {
  return (text || '').split(/\n{2,}/).map(part => part.trim()).filter(Boolean);
}

export function initials(name: string): string {
  return name.replace(/^@/, '').slice(0, 2).toUpperCase();
}

export function parseUsernames(raw: string): string[] {
  const seen = new Set<string>();
  return raw
    .split(/[\s,;]+/)
    .map(item => item.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '').toLowerCase())
    .filter(item => /^[a-z0-9._]{1,30}$/.test(item))
    .filter(item => (seen.has(item) ? false : (seen.add(item), true)));
}

export function errorMessage(error: unknown, fallback = 'Não foi possível concluir. Tente de novo.'): string {
  const response = (error as { response?: { data?: { error?: { message?: string } | string; message?: string } } })?.response;
  const data = response?.data;
  if (typeof data?.error === 'object' && data.error?.message) return data.error.message;
  if (typeof data?.error === 'string') return data.error;
  if (data?.message) return data.message;
  return fallback;
}

/**
 * Endereço da tela remota (noVNC) guardado só neste navegador, de antes de o back-end ter o campo
 * `remote_login_url`. Só é lido para migrar: Configurações oferece o valor para salvar no servidor e o apaga depois.
 */
const LEGACY_REMOTE_SCREEN_KEY = 'social-selling:remote-screen:';

export function getLegacyRemoteScreenUrl(inboxId: string): string {
  try { return window.localStorage.getItem(LEGACY_REMOTE_SCREEN_KEY + inboxId) || ''; } catch { return ''; }
}

export function clearLegacyRemoteScreenUrl(inboxId: string) {
  try { window.localStorage.removeItem(LEGACY_REMOTE_SCREEN_KEY + inboxId); } catch { /* armazenamento indisponível */ }
}

export function isHttpsUrl(value: string): boolean {
  return /^https:\/\/[^\s/?#]+\S*$/i.test(value.trim());
}
