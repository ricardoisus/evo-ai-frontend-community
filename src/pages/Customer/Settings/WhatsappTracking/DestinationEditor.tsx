import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@evoapi/design-system';
import { trackingApi, type Destination } from './trackingApi';
import { ErrorNotice, SectionHeader } from './shared';
import { toFailure, type Failure } from './failure';

export function DestinationEditor({ inbox, destination, onClose, onSave, onDirtyChange }: {
  inbox: string; destination?: Destination; onClose: () => void; onSave: () => void; onDirtyChange: (dirty: boolean) => void;
}) {
  const { t } = useTranslation('whatsappTracking');
  const [failure, setFailure] = useState<Failure>();
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name'));
    const dataset = String(form.get('dataset_id') || '');
    const reference = String(form.get('credential_ref') || '');
    setBusy(true);
    setFailure(undefined);
    try {
      await trackingApi.saveDestination(inbox, { name, dataset_id: dataset || undefined, credential_ref: reference || undefined }, destination?.id);
      toast.success(t('destinations.saved'));
      onSave();
    } catch (error) { setFailure(toFailure(error)); }
    finally { setBusy(false); }
  }
  return <div className="wt-panel">
    <SectionHeader title={t(destination ? 'destinations.edit' : 'destinations.new')}
      action={<Button variant="ghost" onClick={onClose}>{t('back')}</Button>} />
    {failure && <ErrorNotice failure={failure} />}
    <form onSubmit={save} onChange={() => onDirtyChange(true)}>
      <fieldset className="wt-grid" disabled={busy}>
        <label>{t('destinations.name')}<input name="name" defaultValue={destination?.name} maxLength={120} required /></label>
        <label>{t('destinations.datasetId')}
          <input name="dataset_id" defaultValue={destination?.dataset_id} disabled={Boolean(destination)} inputMode="numeric" pattern="[0-9]{1,30}" required />
        </label>
        <div>
          <label>{t('destinations.credential')}
            <input name="credential_ref" aria-describedby="wt-credential-help" placeholder="WHATSAPP_TRACKING_META_…"
              pattern="WHATSAPP_TRACKING_META_[A-Z0-9_]{1,96}" required={!destination} />
          </label>
          <small id="wt-credential-help">{t(destination ? 'destinations.credentialKeep' : 'destinations.credentialHelp')}</small>
        </div>
      </fieldset>
      <div className="wt-actions"><Button type="submit" disabled={busy}>{t('destinations.save')}</Button></div>
    </form>
  </div>;
}
