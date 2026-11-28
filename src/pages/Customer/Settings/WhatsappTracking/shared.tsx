import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger, Button,
} from '@evoapi/design-system';
import type { Failure } from './failure';

export function ErrorNotice({ failure, message, onRetry, retryLabel }: {
  failure: Failure; message?: string; onRetry?: () => void; retryLabel?: string;
}) {
  const { t } = useTranslation('whatsappTracking');
  const text = failure.kind === 'other' ? message || t('errors.action') : t(`errors.${failure.kind}`);
  return <div role="alert" className="wt-error">
    <p>{text}</p>
    {failure.details.length > 0 && <ul>{failure.details.map(detail => <li key={detail}>{detail}</li>)}</ul>}
    {onRetry && <Button type="button" variant="outline" size="sm" onClick={onRetry}>{retryLabel || t('retry')}</Button>}
  </div>;
}

export function Loading() {
  const { t } = useTranslation('whatsappTracking');
  return <div role="status" className="wt-loading">
    <span className="wt-sr">{t('loading')}</span>
    <i /><i /><i />
  </div>;
}

export function Empty({ title, help, action }: { title: string; help?: string; action?: ReactNode }) {
  return <div className="wt-empty"><strong>{title}</strong>{help && <p>{help}</p>}{action}</div>;
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return <header className="wt-section"><h2>{title}</h2>{action}</header>;
}

export function Choices({ group, values }: { group: string; values: readonly string[] }) {
  const { t } = useTranslation('whatsappTracking');
  return <>{values.map(value => <option key={value} value={value}>{t(`${group}.${value}`)}</option>)}</>;
}

export function ConfirmButton({ label, title, body, confirm, disabled, variant = 'outline', onConfirm }: {
  label: string; title: string; body: string; confirm: string; disabled?: boolean;
  variant?: 'default' | 'outline'; onConfirm: () => void;
}) {
  const { t } = useTranslation('whatsappTracking');
  return <AlertDialog>
    <AlertDialogTrigger asChild><Button type="button" variant={variant} disabled={disabled}>{label}</Button></AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{body}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{t('rules.cancel')}</AlertDialogCancel>
        <AlertDialogAction onClick={onConfirm}>{confirm}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
