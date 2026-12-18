import { resetApp } from '@/app/resetApp';
import ConfirmDialog from './ConfirmDialog';
import { SectionText } from './form';

// The confirmation of the app reset, from the desktop's Storage widget and
// /m's Settings. The reset reloads the page, so it never closes on success.
function ResetAppDialog({ onCancel }: { onCancel: () => void }) {
  return (
    <ConfirmDialog
      title="Reset app"
      message={
        <>
          <SectionText>
            Delete everything the app keeps in this browser: its service worker, caches (app files,
            downloaded maps), offline data and settings (layouts on this device, theme, last
            choices)?
          </SectionText>
          <SectionText>
            You are signed out, and the app starts again as on its first visit. Data on the server
            is not affected.
          </SectionText>
        </>
      }
      confirmLabel="Reset"
      onConfirm={resetApp}
      onCancel={onCancel}
    />
  );
}

export default ResetAppDialog;
