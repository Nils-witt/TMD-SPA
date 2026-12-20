import { describe, expect, it } from 'vitest';
import { defaultStartView, startView } from './startView';

const hamburg = { latitude: 53.55, longitude: 9.99, zoom: 11 };
const munich = { latitude: 48.14, longitude: 11.58, zoom: 12 };

describe('startView', () => {
  it("takes the scope's view while the layout keeps the default", () => {
    expect(startView({ ...defaultStartView }, hamburg)).toEqual(hamburg);
  });

  it("keeps the layout's own view", () => {
    expect(startView(munich, hamburg)).toEqual(munich);
    // One changed value is a view of its own.
    const zoomed = { ...defaultStartView, zoom: 7 };
    expect(startView(zoomed, hamburg)).toEqual(zoomed);
  });

  it('keeps the default without a scope view', () => {
    expect(startView({ ...defaultStartView }, null)).toEqual(defaultStartView);
  });
});
