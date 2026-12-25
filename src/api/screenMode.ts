// /screen: a wall display an operator controls (src/screen). It has no user,
// changes nothing, and keeps its data apart from a user's of the same
// browser, so modules ask here instead of being told by every caller.
export const screenPath = '/screen';

export const isScreenPath = (pathname: string) => pathname.replace(/\/+$/, '') === screenPath;

// Known before any module reads its storage; the page never changes between
// the two without a reload. Tests run without a location.
let screen = typeof location !== 'undefined' && isScreenPath(location.pathname);

export const onScreen = () => screen;

// For tests.
export function setOnScreen(v: boolean) {
  screen = v;
}
