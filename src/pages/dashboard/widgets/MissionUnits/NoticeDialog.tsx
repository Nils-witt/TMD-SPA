import { useId, useState } from 'react';
import {
  type MissionNotice,
  type MissionNoticeField,
  missionNoticeFields,
  type MissionUnit,
  missionUnitLabel,
  missionUnitsApi,
} from '@/api/missionUnits';
import ConfirmDialog from '@/components/ConfirmDialog';
import { SectionText } from '@/components/form';
import styles from './MissionUnits.module.scss';

type Props = {
  kind: MissionNotice['kind'];
  unit: MissionUnit;
  // The mission's occurred event, named in the dialog.
  event: string;
  onClose: () => void;
};

// Tells a unit that its mission changed or is aborted. Opens when mounted.
function NoticeDialog({ kind, unit, event, onClose }: Props) {
  const id = useId();
  const [changed, setChanged] = useState<MissionNoticeField[]>([]);
  const [reason, setReason] = useState('');
  const label = missionUnitLabel(unit);
  const isUpdate = kind === 'mission_update';

  const send = async () => {
    await missionUnitsApi.notify(
      unit.id,
      isUpdate ? { kind, changed } : { kind, reason: reason.trim() || undefined },
    );
    onClose();
  };

  return (
    <ConfirmDialog
      title={isUpdate ? 'Send update' : 'Send abort'}
      message={
        isUpdate ? (
          <>
            <SectionText>
              Tell {label} what changed on “{event}”. The unit gets the mission as it is now: its
              type, address, position and event.
            </SectionText>
            <fieldset className={styles.changed}>
              <legend>Changed</legend>
              {missionNoticeFields.map((f) => (
                <label key={f.value} className="row">
                  <input
                    type="checkbox"
                    checked={changed.includes(f.value)}
                    onChange={(e) =>
                      setChanged((prev) =>
                        e.target.checked ? [...prev, f.value] : prev.filter((v) => v !== f.value),
                      )
                    }
                  />
                  {f.label}
                </label>
              ))}
            </fieldset>
          </>
        ) : (
          <>
            <SectionText>
              Tell {label} that “{event}” is aborted for it. The unit stays assigned until you
              release it.
            </SectionText>
            <label htmlFor={`${id}-reason`}>Reason (optional)</label>
            <textarea
              id={`${id}-reason`}
              rows={3}
              maxLength={10000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </>
        )
      }
      confirmLabel={isUpdate ? 'Send Update' : 'Send Abort'}
      canConfirm={!isUpdate || changed.length > 0}
      onCancel={onClose}
      onConfirm={send}
    />
  );
}

export default NoticeDialog;
