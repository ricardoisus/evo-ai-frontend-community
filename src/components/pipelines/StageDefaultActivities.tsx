import { Plus, Trash2 } from 'lucide-react';
import { Button, Input } from '@evoapi/design-system';
import type { StageDefaultActivity } from '@/types/analytics/pipelines';

const TYPES: Array<{ value: StageDefaultActivity['task_type']; label: string }> = [
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'call', label: 'Ligação' },
  { value: 'email', label: 'E-mail' },
  { value: 'meeting', label: 'Reunião' },
  { value: 'note', label: 'Nota' },
  { value: 'other', label: 'Outra' },
];

const PRIORITIES: Array<{ value: StageDefaultActivity['priority']; label: string }> = [
  { value: 'low', label: 'Baixa' },
  { value: 'medium', label: 'Média' },
  { value: 'high', label: 'Alta' },
  { value: 'urgent', label: 'Urgente' },
];

interface Props {
  activities: StageDefaultActivity[];
  onChange: (next: StageDefaultActivity[]) => void;
  disabled?: boolean;
}

/** Modelo de atividades criadas automaticamente quando um negócio entra na etapa. */
export default function StageDefaultActivities({ activities, onChange, disabled }: Props) {
  const update = (index: number, patch: Partial<StageDefaultActivity>) =>
    onChange(activities.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold mb-1">Atividades padrão da etapa</h3>
        <p className="text-sm text-muted-foreground">
          Toda vez que um negócio entra nesta etapa, estas atividades são criadas para o responsável, com o prazo
          contado a partir da entrada.
        </p>
      </div>

      {activities.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          Nenhuma atividade padrão. Adicione, por exemplo, “Primeiro contato” com prazo de 1 hora.
        </p>
      )}

      {activities.map((activity, index) => (
        <div key={index} className="rounded-lg border border-border p-3 space-y-3">
          <div className="flex items-center gap-2">
            <Input
              aria-label={`Título da atividade ${index + 1}`}
              placeholder="Ex.: Pré-qualificação"
              value={activity.title}
              maxLength={255}
              disabled={disabled}
              onChange={event => update(index, { title: event.target.value })}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Remover atividade ${index + 1}`}
              disabled={disabled}
              onClick={() => onChange(activities.filter((_, i) => i !== index))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="grid gap-1 text-xs text-muted-foreground">
              Tipo
              <select
                className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground"
                value={activity.task_type}
                disabled={disabled}
                onChange={event => update(index, { task_type: event.target.value as StageDefaultActivity['task_type'] })}
              >
                {TYPES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs text-muted-foreground">
              Prioridade
              <select
                className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground"
                value={activity.priority}
                disabled={disabled}
                onChange={event => update(index, { priority: event.target.value as StageDefaultActivity['priority'] })}
              >
                {PRIORITIES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs text-muted-foreground">
              Prazo (horas após entrar)
              <Input
                type="number"
                min={0}
                max={8760}
                value={activity.due_in_hours}
                disabled={disabled}
                onChange={event => update(index, { due_in_hours: Math.max(0, Number(event.target.value) || 0) })}
              />
            </label>
          </div>
        </div>
      ))}

      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || activities.length >= 20}
        onClick={() => onChange([...activities, { title: '', task_type: 'follow_up', priority: 'medium', due_in_hours: 24 }])}
      >
        <Plus className="mr-1 h-4 w-4" />Adicionar atividade
      </Button>
    </div>
  );
}
