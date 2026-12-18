import { useState } from 'react';
import type { Overlay } from '@/api/maps';
import { answerProposal, downloadProposed, useProposedDownloads } from '@/api/proposedDownloads';
import { useSession } from './session';

const keyOf = (overlays: readonly Overlay[]) =>
  overlays.map((o) => `${o.id}@${o.version}`).join(' ');

// The state of the proposal's dialog, shared by the desktop and /m: open
// while overlays are proposed that the session has not answered about, and
// after Download, showing their progress, until closed.
export function useProposedDownloadPrompt() {
  const { session } = useSession();
  const pending = useProposedDownloads(session.id);
  const pendingKey = keyOf(pending);
  const [answeredKey, setAnsweredKey] = useState('');
  // The overlays whose download started from the dialog, while it shows them.
  const [started, setStarted] = useState<Overlay[] | null>(null);

  const answer = () => {
    answerProposal(session.id, pending);
    setAnsweredKey(pendingKey);
  };

  return {
    open: started !== null || (pending.length > 0 && pendingKey !== answeredKey),
    overlays: started ?? pending,
    downloading: started !== null,
    download: () => {
      answer();
      setStarted(pending);
      void downloadProposed(pending);
    },
    later: answer,
    close: () => setStarted(null),
  };
}
