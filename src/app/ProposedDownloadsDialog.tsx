import { type FormEvent, useEffect, useRef } from 'react';
import type { Overlay } from '@/api/maps';
import { useOverlayDownload } from '@/api/overlayDownload';
import { downloadStatusText } from '@/api/proposedDownloads';
import { FormActions, SectionText, WidgetForm } from '@/components/form';
import styles from '@/components/ConfirmDialog.module.scss';
import { useProposedDownloadPrompt } from './proposedDownloadPrompt';

function OverlayRow({ overlay }: { overlay: Overlay }) {
  const state = useOverlayDownload(overlay);
  return (
    <SectionText>
      {overlay.name || overlay.id} <span className="muted">{downloadStatusText(state)}</span>
    </SectionText>
  );
}

// Asks to download the overlays admins proposed (map settings) that this
// browser lacks; mounted in the desktop Shell, so it asks once the user
// function is chosen. The download goes on after Close.
function ProposedDownloadsDialog() {
  const prompt = useProposedDownloadPrompt();
  if (!prompt.open) return null;
  return <PromptDialog prompt={prompt} />;
}

function PromptDialog({ prompt }: { prompt: ReturnType<typeof useProposedDownloadPrompt> }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const dismiss = prompt.downloading ? prompt.close : prompt.later;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (prompt.downloading) prompt.close();
    else prompt.download();
  };

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="proposed-downloads-title"
      onCancel={(e) => {
        // Escape: the parent unmounts the dialog.
        e.preventDefault();
        dismiss();
      }}
    >
      <WidgetForm onSubmit={submit}>
        <h2 id="proposed-downloads-title">Download maps for offline use?</h2>
        <div className={styles.message}>
          <SectionText>
            <span className="muted">
              {prompt.downloading
                ? 'The download goes on when you close this. The map options show its progress too.'
                : 'Your administrator suggests keeping these overlays on this device, so the map shows them without a connection.'}
            </span>
          </SectionText>
          <div aria-live="polite">
            {prompt.overlays.map((o) => (
              <OverlayRow key={`${o.id}@${o.version}`} overlay={o} />
            ))}
          </div>
        </div>
        {prompt.downloading ? (
          <FormActions submitLabel="Close" autoFocus />
        ) : (
          <FormActions
            submitLabel="Download"
            onDiscard={prompt.later}
            discardLabel="Later"
            autoFocus
          />
        )}
      </WidgetForm>
    </dialog>
  );
}

export default ProposedDownloadsDialog;
