import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import { useId } from 'react';
import type { Overlay } from '@/api/maps';
import { useOverlayDownload } from '@/api/overlayDownload';
import { downloadStatusText } from '@/api/proposedDownloads';
import { useProposedDownloadPrompt } from '@/app/proposedDownloadPrompt';

function OverlayItem({ overlay }: { overlay: Overlay }) {
  const state = useOverlayDownload(overlay);
  return (
    <ListItem disableGutters>
      <ListItemText primary={overlay.name || overlay.id} secondary={downloadStatusText(state)} />
    </ListItem>
  );
}

// The desktop's ProposedDownloadsDialog for /m: asks to download the
// overlays admins proposed that this device lacks. The download goes on
// after Close; Settings shows its progress too.
function ProposedDownloadsMUI() {
  const prompt = useProposedDownloadPrompt();
  const id = useId();
  const dismiss = prompt.downloading ? prompt.close : prompt.later;
  return (
    <Dialog open={prompt.open} onClose={dismiss} aria-labelledby={id} fullWidth maxWidth="xs">
      <DialogTitle id={id}>Download maps for offline use?</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {prompt.downloading
            ? 'The download goes on when you close this. Settings shows its progress too.'
            : 'Your administrator suggests keeping these overlays on this device, so the map shows them without a connection.'}
        </DialogContentText>
        <List dense aria-live="polite">
          {prompt.overlays.map((o) => (
            <OverlayItem key={`${o.id}@${o.version}`} overlay={o} />
          ))}
        </List>
      </DialogContent>
      <DialogActions>
        {prompt.downloading ? (
          <Button onClick={prompt.close} autoFocus>
            Close
          </Button>
        ) : (
          <>
            <Button onClick={prompt.later}>Later</Button>
            <Button variant="contained" onClick={prompt.download} autoFocus>
              Download
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}

export default ProposedDownloadsMUI;
