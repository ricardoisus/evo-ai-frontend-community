import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Table2, BarChart3 } from 'lucide-react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@evoapi/design-system';
import type { FunnelDailyRow } from '@/types/analytics/dashboard';
import { AXIS_COLOR, GRID_COLOR, MAX_SERIES, OTHER_COLOR, SERIES_COLORS } from './chartTheme';
import { longDate, shortDate } from './stageFlowUtils';

const OTHER = 'Outras origens';
const TOP_SOURCES = MAX_SERIES - 1; // reserva a última cor para "Outras origens"

interface Props {
  daily: FunnelDailyRow[];
}

/** Leads por dia: tempo na horizontal, colunas empilhadas por origem (as 7 maiores + "Outras"). */
export default function DailyLeadsChart({ daily }: Props) {
  const [asTable, setAsTable] = useState(false);

  const { rows, series } = useMemo(() => {
    const totals = new Map<string, number>();
    daily.forEach(day => day.by_source.forEach(s => totals.set(s.name, (totals.get(s.name) ?? 0) + s.count)));
    const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
    const top = ranked.slice(0, ranked.length > MAX_SERIES ? TOP_SOURCES : MAX_SERIES);
    const hasOther = ranked.length > top.length;
    const names = hasOther ? [...top, OTHER] : top;

    const data = daily.map(day => {
      const row: Record<string, number | string> = { date: day.date, label: shortDate(day.date), total: day.total };
      names.forEach(name => { row[name] = 0; });
      day.by_source.forEach(s => {
        const key = top.includes(s.name) ? s.name : OTHER;
        row[key] = (row[key] as number) + s.count;
      });
      return row;
    });
    return {
      rows: data,
      series: names.map((name, idx) => ({ name, color: name === OTHER ? OTHER_COLOR : SERIES_COLORS[idx] })),
    };
  }, [daily]);

  const total = daily.reduce((sum, day) => sum + day.total, 0);
  const peak = daily.reduce((best, day) => (day.total > best.total ? day : best), daily[0] ?? { date: '', total: 0 });
  const tickInterval = rows.length > 16 ? Math.ceil(rows.length / 12) - 1 : 0;

  return (
    <Card data-testid="daily-leads-chart">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">Leads por dia</CardTitle>
            <CardDescription className="mt-1">
              {total} {total === 1 ? 'lead' : 'leads'} no período
              {peak.total > 0 && <> · pico de {peak.total} em {shortDate(peak.date)}</>} · dias de São Paulo
            </CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setAsTable(value => !value)} aria-pressed={asTable}>
            {asTable ? <BarChart3 className="h-4 w-4 mr-1" /> : <Table2 className="h-4 w-4 mr-1" />}
            {asTable ? 'Ver gráfico' : 'Ver tabela'}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {daily.length === 0 || total === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">Nenhum lead chegou no período selecionado.</p>
        ) : asTable ? (
          <div className="max-h-[300px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card"><tr className="text-left text-muted-foreground"><th className="py-1 font-medium">Dia</th><th className="font-medium">Origens</th><th className="text-right font-medium">Leads</th></tr></thead>
              <tbody>
                {[...daily].reverse().map(day => (
                  <tr key={day.date} className="border-t border-border">
                    <td className="py-1.5 whitespace-nowrap capitalize">{longDate(day.date)}</td>
                    <td className="pr-3 text-xs text-muted-foreground">{day.by_source.map(s => `${s.name} ${s.count}`).join(' · ')}</td>
                    <td className="text-right font-semibold">{day.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barCategoryGap="18%">
              <CartesianGrid vertical={false} stroke={GRID_COLOR} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} interval={tickInterval} tick={{ fill: AXIS_COLOR, fontSize: 12 }} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: AXIS_COLOR, fontSize: 12 }} />
              <Tooltip cursor={{ fill: 'rgba(128,128,128,0.10)' }} content={<LeadsTooltip series={series} />} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
              {series.map((s, idx) => (
                <Bar key={s.name} dataKey={s.name} stackId="leads" fill={s.color} stroke="var(--card, #fff)" strokeWidth={1}
                  radius={idx === series.length - 1 ? [3, 3, 0, 0] : 0} isAnimationActive={false} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

function LeadsTooltip({ active, payload, series }: { active?: boolean; payload?: Array<{ payload: Record<string, number | string> }>; series: Array<{ name: string; color: string }> }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const entries = series.filter(s => Number(row[s.name]) > 0);
  return (
    <div className="rounded-lg border bg-background/95 p-3 shadow-lg text-sm min-w-[170px]">
      <div className="font-medium capitalize mb-1">{longDate(String(row.date))}</div>
      {entries.map(s => (
        <div key={s.name} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-muted-foreground"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.name}</span>
          <b>{row[s.name]}</b>
        </div>
      ))}
      <div className="mt-1 pt-1 border-t flex justify-between"><span className="text-muted-foreground">Total</span><b>{row.total}</b></div>
    </div>
  );
}
