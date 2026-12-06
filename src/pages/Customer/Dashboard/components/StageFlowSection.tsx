import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDownRight, ArrowUpRight, ExternalLink, Minus } from 'lucide-react';
import {
  Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@evoapi/design-system';
import { customerDashboardService } from '@/services/dashboard/customerDashboardService';
import type { StageFlowItem, StageFlowParams, StageFlowResponse, StageFlowStageRow } from '@/types/analytics/dashboard';
import type { DashboardOption } from './types';
import { AXIS_COLOR, GRID_COLOR, MAX_SERIES, SERIES_COLORS, heatCell } from './chartTheme';
import { type PeriodPreset, deltaPercent, isWeekend, longDate, presetRange, shortDate, todayInSaoPaulo, weekdayShort } from './stageFlowUtils';

interface Props {
  pipelines: DashboardOption[];
  /** Pipeline escolhida nos filtros gerais da página (opcional). */
  initialPipelineId?: string;
  teamId?: string;
  inboxId?: string;
  userId?: string;
}

const PRESETS: Array<{ id: Exclude<PeriodPreset, 'custom'>; label: string }> = [
  { id: '7', label: '7 dias' },
  { id: '14', label: '14 dias' },
  { id: '30', label: '30 dias' },
];

const STATUS_LABEL: Record<string, string> = { open: 'Aberto', won: 'Ganho', lost: 'Perdido' };
const DEFAULT_SELECTED = 5;

function Delta({ current, previous }: { current: number; previous: number }) {
  const pct = deltaPercent(current, previous);
  if (pct === null) return <span className="text-xs text-muted-foreground inline-flex items-center gap-1"><Minus className="h-3 w-3" />sem base</span>;
  const Icon = pct === 0 ? Minus : pct > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="text-xs text-muted-foreground inline-flex items-center gap-1" title={`${previous} no período anterior`}>
      <Icon className="h-3 w-3" />{pct > 0 ? '+' : ''}{pct}% vs. período anterior ({previous})
    </span>
  );
}

export default function StageFlowSection({ pipelines, initialPipelineId, teamId, inboxId, userId }: Props) {
  const [pipelineId, setPipelineId] = useState<string>(initialPipelineId ?? '');
  const [preset, setPreset] = useState<PeriodPreset>('14');
  const [customRange, setCustomRange] = useState(() => presetRange('14'));
  const [data, setData] = useState<StageFlowResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, number> | null>(null); // stageId -> slot de cor
  const [cell, setCell] = useState<{ stage: StageFlowStageRow; date: string } | null>(null);
  const [cellItems, setCellItems] = useState<StageFlowItem[] | null>(null);
  const [cellLoading, setCellLoading] = useState(false);

  const range = useMemo(() => (preset === 'custom' ? customRange : presetRange(preset)), [preset, customRange]);

  const baseParams = useMemo<StageFlowParams>(() => {
    const params: StageFlowParams = { since: range.since, until: range.until };
    if (pipelineId) params.pipeline_id = pipelineId;
    if (teamId) params.team_id = teamId;
    if (inboxId) params.inbox_id = inboxId;
    if (userId) params.user_id = userId;
    return params;
  }, [pipelineId, range, teamId, inboxId, userId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setCell(null);
    customerDashboardService.getStageFlow(baseParams)
      .then(response => {
        if (cancelled) return;
        setData(response);
        if (!pipelineId && response.pipeline) setPipelineId(response.pipeline.id);
      })
      .catch(err => {
        if (cancelled) return;
        console.error('Error loading stage flow:', err);
        setError('Não foi possível carregar o avanço por etapa.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // pipelineId entra via baseParams; evita refetch quando só o preenchimento inicial muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseParams]);

  // Seleção do gráfico: ao trocar de funil, volta às primeiras etapas.
  useEffect(() => {
    if (!data?.stages.length) return;
    setSelected(prev => {
      const valid = prev && Object.keys(prev).every(id => data.stages.some(stage => stage.id === id));
      if (valid && Object.keys(prev).length > 0) return prev;
      return Object.fromEntries(data.stages.slice(0, DEFAULT_SELECTED).map((stage, idx) => [stage.id, idx]));
    });
  }, [data?.pipeline?.id, data?.stages]);

  const openCell = useCallback((stage: StageFlowStageRow, date: string) => {
    setCell({ stage, date });
    setCellItems(null);
    setCellLoading(true);
    customerDashboardService.getStageFlowItems({ ...baseParams, stage_id: stage.id, date })
      .then(setCellItems)
      .catch(err => { console.error('Error loading stage flow items:', err); setCellItems([]); })
      .finally(() => setCellLoading(false));
  }, [baseParams]);

  const toggleStage = (stageId: string) => {
    setSelected(prev => {
      const current = { ...(prev ?? {}) };
      if (stageId in current) { delete current[stageId]; return current; }
      const used = new Set(Object.values(current));
      const slot = SERIES_COLORS.findIndex((_, idx) => !used.has(idx));
      if (slot === -1) return current; // máximo de 8 etapas no gráfico
      current[stageId] = slot;
      return current;
    });
  };

  const chartStages = useMemo(
    () => (data?.stages ?? []).filter(stage => selected && stage.id in selected),
    [data?.stages, selected],
  );
  const chartRows = useMemo(() => {
    if (!data) return [];
    return data.days.map((date, idx) => {
      const row: Record<string, number | string> = { date, label: shortDate(date) };
      chartStages.forEach(stage => { row[stage.id] = stage.daily[idx] ?? 0; });
      return row;
    });
  }, [data, chartStages]);

  const busiestDay = useMemo(() => {
    if (!data || data.total === 0) return null;
    const idx = data.day_totals.indexOf(Math.max(...data.day_totals));
    return { date: data.days[idx], count: data.day_totals[idx] };
  }, [data]);
  const topStage = useMemo(() => {
    if (!data || data.total === 0) return null;
    return data.stages.reduce((best, stage) => (stage.total > best.total ? stage : best), data.stages[0]);
  }, [data]);

  return (
    <section className="space-y-4" data-testid="stage-flow-section">
      <div>
        <h2 className="text-lg font-semibold">Avanço por etapa, por dia</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Quantos negócios entraram em cada etapa do funil em cada dia (a chegada do lead conta na primeira etapa). Dias de São Paulo.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px]">
          <label className="text-xs text-muted-foreground block mb-1" htmlFor="stage-flow-pipeline">Funil</label>
          <Select value={pipelineId} onValueChange={setPipelineId}>
            <SelectTrigger id="stage-flow-pipeline" aria-label="Funil"><SelectValue placeholder="Escolha o funil" /></SelectTrigger>
            <SelectContent>
              {pipelines.map(pipeline => <SelectItem key={pipeline.id} value={pipeline.id}>{pipeline.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <span className="text-xs text-muted-foreground block mb-1">Período</span>
          <div className="flex gap-1" role="group" aria-label="Período">
            {PRESETS.map(item => (
              <Button key={item.id} size="sm" variant={preset === item.id ? 'default' : 'outline'} onClick={() => setPreset(item.id)} aria-pressed={preset === item.id}>{item.label}</Button>
            ))}
            <Button size="sm" variant={preset === 'custom' ? 'default' : 'outline'} onClick={() => setPreset('custom')} aria-pressed={preset === 'custom'}>Personalizado</Button>
          </div>
        </div>
        {preset === 'custom' && (
          <div className="flex items-end gap-2">
            <div>
              <label className="text-xs text-muted-foreground block mb-1" htmlFor="stage-flow-since">De</label>
              <Input id="stage-flow-since" type="date" max={customRange.until} value={customRange.since} onChange={e => e.target.value && setCustomRange(prev => ({ ...prev, since: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1" htmlFor="stage-flow-until">Até</label>
              <Input id="stage-flow-until" type="date" min={customRange.since} max={todayInSaoPaulo()} value={customRange.until} onChange={e => e.target.value && setCustomRange(prev => ({ ...prev, until: e.target.value }))} />
            </div>
          </div>
        )}
      </div>

      {error && <Card><CardContent className="pt-6 text-sm text-red-600">{error}</CardContent></Card>}

      {!error && data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card><CardHeader className="pb-1"><CardDescription>Entradas em etapas no período</CardDescription></CardHeader>
              <CardContent><div className="text-2xl font-semibold" data-testid="stage-flow-total">{data.total}</div><Delta current={data.total} previous={data.previous_total} /></CardContent></Card>
            <Card><CardHeader className="pb-1"><CardDescription>Dia mais movimentado</CardDescription></CardHeader>
              <CardContent><div className="text-2xl font-semibold">{busiestDay ? shortDate(busiestDay.date) : '—'}</div><span className="text-xs text-muted-foreground">{busiestDay ? `${busiestDay.count} entradas · ${weekdayShort(busiestDay.date)}` : 'sem movimento'}</span></CardContent></Card>
            <Card><CardHeader className="pb-1"><CardDescription>Etapa com mais entradas</CardDescription></CardHeader>
              <CardContent><div className="text-2xl font-semibold truncate">{topStage?.name ?? '—'}</div><span className="text-xs text-muted-foreground">{topStage ? `${topStage.total} entradas no período` : 'sem movimento'}</span></CardContent></Card>
          </div>

          <Card className={loading ? 'opacity-60 transition-opacity' : ''}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Matriz etapa × dia{data.pipeline ? ` — ${data.pipeline.name}` : ''}</CardTitle>
              <CardDescription>Clique em uma célula para ver os negócios daquele dia. Cada negócio conta uma vez por etapa por dia.</CardDescription>
            </CardHeader>
            <CardContent>
              {data.stages.length === 0 ? (
                <p className="text-sm text-muted-foreground">Este funil não tem etapas configuradas.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="text-sm border-separate border-spacing-0" data-testid="stage-flow-matrix">
                    <thead>
                      <tr>
                        <th className="sticky left-0 z-10 bg-card text-left font-medium text-muted-foreground pr-3 py-1 min-w-[190px]">Etapa</th>
                        {data.days.map(date => (
                          <th key={date} className={`px-1 py-1 text-center font-normal min-w-[38px] ${isWeekend(date) ? 'bg-muted/40' : ''}`} title={longDate(date)}>
                            <div className="text-xs text-foreground">{shortDate(date)}</div>
                            <div className="text-[10px] text-muted-foreground">{weekdayShort(date)}</div>
                          </th>
                        ))}
                        <th className="px-3 py-1 text-right font-medium text-muted-foreground min-w-[110px]">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.stages.map(stage => (
                        <tr key={stage.id}>
                          <th scope="row" className="sticky left-0 z-10 bg-card text-left font-normal pr-3 py-0.5 border-t border-border/50">
                            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: stage.color ?? '#9c9c9c' }} />{stage.name}</span>
                          </th>
                          {stage.daily.map((value, idx) => {
                            const date = data.days[idx];
                            const heat = heatCell(value, data.max_cell);
                            const active = cell?.stage.id === stage.id && cell.date === date;
                            return (
                              <td key={date} className="p-0.5 border-t border-border/50 text-center">
                                {value > 0 ? (
                                  <button type="button" onClick={() => openCell(stage, date)}
                                    aria-label={`${stage.name}, ${shortDate(date)}: ${value} ${value === 1 ? 'negócio' : 'negócios'}`}
                                    className={`h-8 w-full min-w-[34px] rounded font-medium hover:ring-2 hover:ring-primary/60 focus-visible:ring-2 focus-visible:ring-primary ${active ? 'ring-2 ring-primary' : ''}`}
                                    style={{ background: heat?.background, color: heat?.light ? '#fff' : '#191919' }}>
                                    {value}
                                  </button>
                                ) : (
                                  <span className="block h-8 leading-8 text-muted-foreground/40" aria-label={`${stage.name}, ${shortDate(date)}: nenhum`}>·</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-3 py-0.5 text-right border-t border-border/50 whitespace-nowrap">
                            <b>{stage.total}</b>
                            <span className="block text-[11px] text-muted-foreground">ant. {stage.previous_total} · agora {stage.current}</span>
                          </td>
                        </tr>
                      ))}
                      <tr>
                        <th scope="row" className="sticky left-0 z-10 bg-card text-left font-medium pr-3 py-1 border-t-2 border-border">Total do dia</th>
                        {data.day_totals.map((value, idx) => <td key={data.days[idx]} className="text-center font-semibold border-t-2 border-border">{value}</td>)}
                        <td className="px-3 text-right font-semibold border-t-2 border-border">{data.total}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
              {data.stages.length > 0 && data.total === 0 && <p className="text-sm text-muted-foreground mt-3">Nenhum negócio entrou em etapas neste período.</p>}
            </CardContent>
          </Card>

          {cell && (
            <Card data-testid="stage-flow-cell-items">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{cell.stage.name} · <span className="capitalize">{longDate(cell.date)}</span></CardTitle>
                    <CardDescription>Negócios que entraram nesta etapa neste dia.</CardDescription>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setCell(null)}>Fechar</Button>
                </div>
              </CardHeader>
              <CardContent>
                {cellLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
                {!cellLoading && cellItems && cellItems.length === 0 && <p className="text-sm text-muted-foreground">Nenhum negócio encontrado.</p>}
                {!cellLoading && cellItems && cellItems.length > 0 && (
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-muted-foreground"><th className="py-1 font-medium">Negócio</th><th className="font-medium">Veio de</th><th className="font-medium">Etapa agora</th><th className="font-medium">Responsável</th><th className="font-medium">Hora</th><th className="font-medium">Situação</th><th /></tr></thead>
                    <tbody>
                      {cellItems.map(item => (
                        <tr key={item.id} className="border-t border-border">
                          <td className="py-1.5 pr-2 font-medium">{item.title}</td>
                          <td className="pr-2 text-muted-foreground">{item.from_stage ?? (item.movement_type === 'system' ? 'Chegada' : '—')}</td>
                          <td className="pr-2">{item.current_stage ?? '—'}</td>
                          <td className="pr-2 text-muted-foreground">{item.owner ?? 'Sem responsável'}</td>
                          <td className="pr-2 whitespace-nowrap">{new Date(item.moved_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}</td>
                          <td className="pr-2">{STATUS_LABEL[item.deal_status] ?? item.deal_status}</td>
                          <td className="text-right">{item.conversation_id && <Link to={`/conversations/${item.conversation_id}`} className="inline-flex items-center gap-1 text-primary hover:underline" aria-label={`Abrir conversa de ${item.title}`}><ExternalLink className="h-3.5 w-3.5" />Conversa</Link>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          )}

          {data.stages.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Entradas por dia nas etapas escolhidas</CardTitle>
                <CardDescription>Escolha até {MAX_SERIES} etapas para comparar a evolução dia a dia.</CardDescription>
                <div className="flex flex-wrap gap-2 pt-2" role="group" aria-label="Etapas do gráfico">
                  {data.stages.map(stage => {
                    const slot = selected?.[stage.id];
                    const on = slot !== undefined;
                    return (
                      <button key={stage.id} type="button" onClick={() => toggleStage(stage.id)} aria-pressed={on}
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${on ? 'bg-muted font-medium' : 'text-muted-foreground'}`}>
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: on ? SERIES_COLORS[slot] : 'transparent', border: on ? 'none' : '1px solid #9c9c9c' }} />
                        {stage.name}
                      </button>
                    );
                  })}
                </div>
              </CardHeader>
              <CardContent>
                {chartStages.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-6 text-center">Escolha ao menos uma etapa.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartRows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barCategoryGap="18%">
                      <CartesianGrid vertical={false} stroke={GRID_COLOR} />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} interval={chartRows.length > 16 ? Math.ceil(chartRows.length / 12) - 1 : 0} tick={{ fill: AXIS_COLOR, fontSize: 12 }} />
                      <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: AXIS_COLOR, fontSize: 12 }} />
                      <Tooltip cursor={{ fill: 'rgba(128,128,128,0.10)' }} content={<FlowTooltip stages={chartStages} slots={selected ?? {}} />} />
                      <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} formatter={(value: string) => chartStages.find(stage => stage.id === value)?.name ?? value} />
                      {chartStages.map((stage, idx) => (
                        <Bar key={stage.id} dataKey={stage.id} name={stage.name} stackId="flow" fill={SERIES_COLORS[selected?.[stage.id] ?? idx]} stroke="var(--card, #fff)" strokeWidth={1}
                          radius={idx === chartStages.length - 1 ? [3, 3, 0, 0] : 0} isAnimationActive={false} />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {!error && !data && loading && <p className="text-sm text-muted-foreground">Carregando avanço por etapa…</p>}
    </section>
  );
}

function FlowTooltip({ active, payload, stages, slots }: { active?: boolean; payload?: Array<{ payload: Record<string, number | string> }>; stages: StageFlowStageRow[]; slots: Record<string, number> }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const entries = stages.filter(stage => Number(row[stage.id]) > 0);
  const total = entries.reduce((sum, stage) => sum + Number(row[stage.id]), 0);
  return (
    <div className="rounded-lg border bg-background/95 p-3 shadow-lg text-sm min-w-[200px]">
      <div className="font-medium capitalize mb-1">{longDate(String(row.date))}</div>
      {entries.length === 0 && <div className="text-muted-foreground">Sem entradas</div>}
      {entries.map(stage => (
        <div key={stage.id} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-muted-foreground"><span className="h-2 w-2 rounded-full" style={{ background: SERIES_COLORS[slots[stage.id] ?? 0] }} />{stage.name}</span>
          <b>{row[stage.id]}</b>
        </div>
      ))}
      {entries.length > 1 && <div className="mt-1 pt-1 border-t flex justify-between"><span className="text-muted-foreground">Total</span><b>{total}</b></div>}
    </div>
  );
}
