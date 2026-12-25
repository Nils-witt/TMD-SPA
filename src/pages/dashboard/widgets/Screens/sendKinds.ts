export type SendKind = 'layout' | 'selection' | 'map';

export const sendLabels: Record<SendKind, string> = {
  layout: 'Layout',
  selection: 'Mission',
  map: 'Map View',
};

export const sendKinds = Object.keys(sendLabels) as SendKind[];
