import { AlarmClock, ArrowDownRight, ArrowUpRight, CalendarDays, Minus, Trophy, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@evoapi/design-system';
import type { CustomerDashboardFunnel, FunnelDaySummary } from '@/types/analytics/dashboard';
import { formatCurrency } from './dashboardUtils';

const weekday = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });

function Delta({ current, previous, inverse = false }: { current: number; previous: number; inverse?: boolean }) {
  if (previous === 0 && current === 0) return <span className="text-xs text-muted-foreground inline-flex items-center gap-1"><Minus className="h-3 w-3" />sem base</span>;
  const pct = previous === 0 ? 100 : ((current - previous) / previous) * 100;
  const up = pct > 0;
  const good = inverse ? !up : up;
  const Icon = pct === 0 ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const tone = pct === 0 ? 'text-muted-foreground' : good ? 'text-emerald-600' : 'text-red-600';
  return <span className={`text-xs inline-flex items-center gap-1 ${tone}`}><Icon className="h-3 w-3" />{Math.abs(Math.round(pct))}% vs. período anterior</span>;
}

function DayCard({ title, day, accent }: { title: string; day: FunnelDaySummary; accent: string }) {
  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
          <span className={`h-8 w-8 rounded-lg flex items-center justify-center ${accent}`}><CalendarDays className="h-4 w-4" /></span>
          {title}<span className="ml-auto text-xs font-normal">{weekday(day.date)}</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-4xl font-semibold">{day.count}</div>
        <p className="text-sm text-muted-foreground mt-1">{day.count === 1 ? 'lead chegou' : 'leads chegaram'}</p>
        {day.by_source.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {day.by_source.slice(0, 4).map(source => (
              <li key={source.name} className="flex justify-between gap-2"><span className="truncate text-muted-foreground">{source.name}</span><b>{source.count}</b></li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function Kpi({ title, value, children, icon: Icon, accent }: { title: string; value: string | number; children?: React.ReactNode; icon: typeof Trophy; accent: string }) {
  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row items-start justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <span className={`h-8 w-8 rounded-lg flex items-center justify-center ${accent}`}><Icon className="h-4 w-4" /></span>
      </CardHeader>
      <CardContent><div className="text-2xl font-semibold">{value}</div><div className="mt-1">{children}</div></CardContent>
    </Card>
  );
}

export default function DashboardFunnelSection({ funnel }: { funnel: CustomerDashboardFunnel }) {
  const { period, previous_period: prev } = funnel;
  const maxEntered = Math.max(1, ...funnel.stages.map(stage => stage.entered));
  const maxDaily = Math.max(1, ...funnel.daily.map(row => row.total));

  return (
    <section className="space-y-4" data-testid="dashboard-funnel">
      <div>
        <h2 className="text-lg font-semibold">Funil comercial</h2>
        <p className="text-sm text-muted-foreground mt-1">Chegada de leads, andamento por etapa e follow-ups pendentes.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <DayCard title="Leads de hoje" day={funnel.today} accent="bg-violet-500/10 text-violet-600" />
        <DayCard title="Leads de ontem" day={funnel.yesterday} accent="bg-sky-500/10 text-sky-600" />
        <Kpi title="Precisam de follow-up" value={funnel.needs_follow_up} icon={AlarmClock} accent="bg-amber-500/10 text-amber-600">
          <span className="text-xs text-muted-foreground">{funnel.overdue_tasks} atividade(s) atrasada(s)</span>
        </Kpi>
        <Kpi title="Negócios em aberto" value={period.open_deals} icon={CalendarDays} accent="bg-emerald-500/10 text-emerald-600">
          <span className="text-xs text-muted-foreground">{formatCurrency(period.open_value)} em valor</span>
        </Kpi>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi title="Novos leads no período" value={period.new_leads} icon={CalendarDays} accent="bg-violet-500/10 text-violet-600"><Delta current={period.new_leads} previous={prev.new_leads} /></Kpi>
        <Kpi title="Ganhos" value={`${period.won} · ${formatCurrency(period.won_value)}`} icon={Trophy} accent="bg-emerald-500/10 text-emerald-600"><Delta current={period.won} previous={prev.won} /></Kpi>
        <Kpi title="Perdidos" value={period.lost} icon={XCircle} accent="bg-red-500/10 text-red-600"><Delta current={period.lost} previous={prev.lost} inverse /></Kpi>
        <Kpi title="Conversão · ciclo médio" value={`${period.conversion_rate}% · ${period.avg_cycle_days} d`} icon={Trophy} accent="bg-sky-500/10 text-sky-600"><Delta current={period.conversion_rate} previous={prev.conversion_rate} /></Kpi>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Leads por dia (últimos 14 dias)</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted-foreground"><th className="py-1 font-medium">Dia</th><th className="font-medium">Origem</th><th className="text-right font-medium">Leads</th></tr></thead>
              <tbody>
                {funnel.daily.map(row => (
                  <tr key={row.date} className="border-t border-border">
                    <td className="py-1.5 whitespace-nowrap capitalize">{weekday(row.date)}</td>
                    <td className="pr-3">
                      <div className="h-2 rounded-full bg-muted overflow-hidden" aria-hidden="true"><div className="h-full bg-primary/70" style={{ width: `${(row.total / maxDaily) * 100}%` }} /></div>
                      {row.by_source.length > 0 && <span className="text-xs text-muted-foreground">{row.by_source.map(source => `${source.name} ${source.count}`).join(' · ')}</span>}
                    </td>
                    <td className="text-right font-semibold">{row.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Funil por etapa</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {funnel.stages.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma etapa configurada.</p>}
            {funnel.stages.map(stage => (
              <div key={stage.id}>
                <div className="flex justify-between text-sm"><span className="truncate">{stage.name}</span><span className="text-muted-foreground">{stage.entered} entraram · {stage.current} agora{stage.needs_follow_up ? ` · ${stage.needs_follow_up} follow-up` : ''}</span></div>
                <div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(stage.entered / maxEntered) * 100}%`, background: stage.color }} /></div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {funnel.owners.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Por responsável</CardTitle></CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted-foreground"><th className="py-1 font-medium">Responsável</th><th className="text-right font-medium">Abertos</th><th className="text-right font-medium">Ganhos</th><th className="text-right font-medium">Perdidos</th></tr></thead>
              <tbody>{funnel.owners.map(owner => <tr key={owner.id ?? 'none'} className="border-t border-border"><td className="py-1.5">{owner.name}</td><td className="text-right">{owner.open}</td><td className="text-right">{owner.won}</td><td className="text-right">{owner.lost}</td></tr>)}</tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
