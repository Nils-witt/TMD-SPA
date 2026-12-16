import { describe, expect, it } from 'vitest';
import { dashboardTitle, documentTitle, formatDocumentTitle } from './pageTitle';

describe('documentTitle', () => {
  it.each([
    ['/m/missions', 'Missions - SPA - TMD'],
    ['/m/missions/', 'Missions - SPA - TMD'],
    ['/m/missions/new', 'New mission - SPA - TMD'],
    ['/m/missions/abc', 'Mission - SPA - TMD'],
    ['/m/uhs/patients/abc', 'Patient - SPA - TMD'],
    ['/m/uhs/patients/abc/transport', 'Transport - SPA - TMD'],
    ['/m/messages/new', 'New message - SPA - TMD'],
    ['/m', 'SPA - TMD'],
    ['/unknown', 'SPA - TMD'],
  ])('titles %s', (path, title) => {
    expect(documentTitle(path)).toBe(title);
  });

  it('formats a title without a page', () => {
    expect(formatDocumentTitle()).toBe('SPA - TMD');
    expect(formatDocumentTitle('Login')).toBe('Login - SPA - TMD');
  });

  it('names the layout and the monitor of the desktop', () => {
    expect(dashboardTitle('Default')).toBe('Default - SPA - TMD');
    expect(dashboardTitle('Lage', 'Left')).toBe('Lage (Left) - SPA - TMD');
  });
});
