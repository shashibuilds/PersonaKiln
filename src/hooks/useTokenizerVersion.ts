import { useSyncExternalStore } from 'react';
import { getTokenizerVersion, subscribeTokenizer } from '../utils/tokenizer';

/**
 * Re-renders the component when the lazily loaded exact tokenizer becomes
 * available, so token totals switch from the char-ratio estimate to exact
 * counts without any other state change.
 */
export function useTokenizerVersion(): number {
  return useSyncExternalStore(subscribeTokenizer, getTokenizerVersion, getTokenizerVersion);
}
