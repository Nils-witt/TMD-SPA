import { useId, useState } from 'react';
import { useOnCache } from '@/api/connectivity';
import { type LinkInput, type Screen, screensApi } from '@/api/screens';
import { sessionScopeName, useCan, useSession } from '@/app/session';
import ConfirmDialog from '@/components/ConfirmDialog';
import { FieldRow, SectionText } from '@/components/form';
import {
  defaultLinkMs,
  durationText,
  endProblem,
  fromLocalInput,
  toLocalInput,
} from './screenText';

// Links a waiting screen to the session's scope, or changes the end and the
// switches of its link.
function LinkDialog({
  screen,
  maxSeconds,
  onDone,
  onCancel,
}: {
  screen: Screen;
  maxSeconds: number;
  onDone: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const { link } = screen;
  const { session } = useSession();
  const patientsView = useCan('patients.view');
  const messagesView = useCan('messages.view_all');
  const onCache = useOnCache();
  const [end, setEnd] = useState(() =>
    toLocalInput(
      link
        ? new Date(link.expires_at)
        : new Date(Date.now() + Math.min(defaultLinkMs, maxSeconds * 1000)),
    ),
  );
  const [patients, setPatients] = useState(link?.patients ?? false);
  const [messages, setMessages] = useState(link?.messages ?? false);
  const at = fromLocalInput(end);
  // An end left as it is was accepted before.
  const endChanged = !link || end !== toLocalInput(new Date(link.expires_at));
  const problem = endChanged ? endProblem(at, maxSeconds) : null;

  const save = async () => {
    if (!at) return;
    // The last minute allowed may be past the limit by its seconds.
    const latest = Date.now() + maxSeconds * 1000 - 1000;
    const expiresAt = new Date(Math.min(at.getTime(), latest)).toISOString();
    if (!link) {
      await screensApi.link(screen.id, { expires_at: expiresAt, patients, messages });
    } else {
      const patch: Partial<LinkInput> = {
        ...(endChanged && { expires_at: expiresAt }),
        ...(patients !== link.patients && { patients }),
        ...(messages !== link.messages && { messages }),
      };
      if (Object.keys(patch).length > 0) await screensApi.update(screen.id, patch);
    }
    onDone();
  };

  // Whoever may not see it may still switch it off.
  const patientsOff = !patients && (!patientsView.allowed || onCache);
  const messagesOff = !messages && !messagesView.allowed;
  return (
    <ConfirmDialog
      title={link ? `Change the link of ${screen.name}` : `Link ${screen.name}`}
      message={
        <>
          {!link && (
            <SectionText>
              Check that the display shows <strong translate="no">{screen.name}</strong>. It will
              show the missions, logbook, units and sketch of {sessionScopeName(session)} to
              everyone in front of it.
            </SectionText>
          )}
          <FieldRow id={`${id}-end`} label="Until" marked>
            <input
              id={`${id}-end`}
              type="datetime-local"
              name="expires-at"
              autoComplete="off"
              required
              value={end}
              aria-describedby={`${id}-end-hint`}
              onChange={(e) => setEnd(e.target.value)}
            />
          </FieldRow>
          <SectionText>
            <span id={`${id}-end-hint`} className="muted" role="status">
              {problem ?? `At most ${durationText(maxSeconds)} from now.`}
            </span>
          </SectionText>
          <label title={onCache ? 'A local cache has no patients.' : patientsView.hint}>
            <input
              type="checkbox"
              checked={patients}
              disabled={patientsOff}
              onChange={(e) => setPatients(e.target.checked)}
            />{' '}
            Show patients
          </label>
          <label title={messagesView.hint}>
            <input
              type="checkbox"
              checked={messages}
              disabled={messagesOff}
              onChange={(e) => setMessages(e.target.checked)}
            />{' '}
            Show all messages
          </label>
        </>
      }
      confirmLabel={link ? 'Save Link' : 'Link Screen'}
      canConfirm={problem === null}
      onConfirm={save}
      onCancel={onCancel}
    />
  );
}

export default LinkDialog;
