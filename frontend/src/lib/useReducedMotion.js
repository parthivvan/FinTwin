import { useSyncExternalStore } from 'react';

const preference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

function subscribe(update) {
  preference?.addEventListener('change', update);
  return () => preference?.removeEventListener('change', update);
}

const reduced = () => preference?.matches ?? true;

export default function useReducedMotion() {
  return useSyncExternalStore(subscribe, reduced, () => true);
}
