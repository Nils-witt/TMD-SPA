import { useEffect, useMemo, useState } from 'react';
import { useReadOnly } from './connectivity';
import { cacheStorageAvailable, overlayCacheName } from './mapCaches';
import { type Overlay, useMapSettings, useOverlays } from './maps';
import {
  downloadOverlay,
  type OverlayDownloadState,
  overlayDownloading,
  readOverlayDownload,
} from './overlayDownload';

// Admins name overlays (map settings' proposed_downloads) every client should
// have offline. After sign-in and choosing a user function, the app asks to
// download those whose current version this browser lacks. An answer, either
// one, holds for the API session: the next session asks again about what is
// still missing, and a new version or a newly proposed overlay asks at once.

const answeredKey = 'universam.proposedDownloads';

type Answered = { session: string; versions: string[] };

const versionKey = (o: Overlay) => overlayCacheName(o.id, o.version);

// The proposed overlays the tile server lists for the user, in the admin's
// order; others (deleted, or hidden from the user) are skipped.
export function proposedOverlays(
  proposed: readonly string[],
  listed: readonly Overlay[],
): Overlay[] {
  const byId = new Map(listed.map((o) => [o.id, o]));
  return proposed.flatMap((id) => byId.get(id) ?? []);
}

// The overlay versions the session answered about.
export function answeredVersions(session: string): Set<string> {
  try {
    const a = JSON.parse(localStorage.getItem(answeredKey) ?? 'null') as Answered | null;
    return new Set(a?.session === session && Array.isArray(a.versions) ? a.versions : []);
  } catch {
    return new Set();
  }
}

// Remembers the answer to the overlays' proposal for the session.
export function answerProposal(session: string, overlays: readonly Overlay[]) {
  const versions = [...answeredVersions(session), ...overlays.map(versionKey)];
  try {
    localStorage.setItem(answeredKey, JSON.stringify({ session, versions } satisfies Answered));
  } catch {
    // Without storage the app asks again after a reload, which is all it costs.
  }
}

// One after the other, as each download already uses the connections a
// browser opens to the tile server. Goes on after the dialog closes.
export async function downloadProposed(overlays: readonly Overlay[]): Promise<void> {
  for (const o of overlays) await downloadOverlay(o);
}

// The proposed overlays this browser has not downloaded whole and the
// session has not answered about yet; empty until known, offline, and where
// the browser has no Cache Storage.
export function useProposedDownloads(session: string): Overlay[] {
  const { settings } = useMapSettings();
  const { overlays } = useOverlays();
  // Not at a local cache either: its overlays may be older than the cloud's.
  const unavailable = useReadOnly();
  const candidates = useMemo(
    () => proposedOverlays(settings?.proposed_downloads ?? [], overlays?.overlays ?? []),
    [settings?.proposed_downloads, overlays],
  );
  // Tells a result apart from one for other versions.
  const candidatesKey = candidates.map(versionKey).join(' ');
  const [missing, setMissing] = useState<{ key: string; overlays: Overlay[] }>({
    key: '',
    overlays: [],
  });

  useEffect(() => {
    if (unavailable || !cacheStorageAvailable() || candidates.length === 0) return;
    let cancelled = false;
    const answered = answeredVersions(session);
    const open = candidates.filter(
      (o) => !answered.has(versionKey(o)) && !overlayDownloading(o.id, o.version),
    );
    void Promise.all(
      open.map((o) =>
        readOverlayDownload(o).then(
          (s) => s.status !== 'done',
          () => true,
        ),
      ),
    ).then((lacking) => {
      if (!cancelled) {
        setMissing({ key: candidatesKey, overlays: open.filter((_, i) => lacking[i]) });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [candidates, candidatesKey, session, unavailable]);

  return !unavailable && missing.key === candidatesKey ? missing.overlays : [];
}

const percent = new Intl.NumberFormat(undefined, { style: 'percent' });

// A line on the overlay's download, for the proposal's list.
export function downloadStatusText(s: OverlayDownloadState): string {
  switch (s.status) {
    case 'downloading':
      return s.total > 0
        ? `Downloading, ${percent.format(Math.floor((s.done / s.total) * 100) / 100)}`
        : 'Starting…';
    case 'done':
      return `Available offline (${s.total.toLocaleString()} tiles)`;
    case 'partial':
      return `${s.cached.toLocaleString()} of ${s.total.toLocaleString()} tiles downloaded`;
    case 'error':
      return `Download failed: ${s.message}`;
    case 'none':
      return 'Not downloaded';
    default:
      return '';
  }
}
