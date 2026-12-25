import { createContext, use } from 'react';
import type { ScreenLink } from '@/api/screens';

// What the operator linked this screen to and sent it; null anywhere but on a
// linked screen.
export const ScreenLinkContext = createContext<ScreenLink | null>(null);

export const useScreenLink = () => use(ScreenLinkContext);
