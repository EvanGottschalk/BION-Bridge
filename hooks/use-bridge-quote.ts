'use client';

import { useEffect, useRef, useState } from 'react';
import { isRelayChainSupported, RelayApiError } from '@/lib/relay/client';
import { loadProvider, PROVIDER_FEE_BPS, QUOTE_TIMINGS, selectProviderId } from '@/lib/bridge/router';
import { estimateOutput } from '@/lib/bridge/estimate';
import {
  BridgeQuoteError,
  type BridgeProviderId,
  type BridgeQuoteState,
  type BridgeRoute,
} from '@/lib/bridge/types';
import { getActiveChain, type ActiveChainKey } from '@/config/active_chains';
import { QUOTE_PLACEHOLDER_ADDRESSES } from '@/config/estimate_config';
import { RELAY_UNAVAILABLE_ERROR_CODES } from '@/config/relay_config';
import { QUOTE_UNAVAILABLE_COPY, SWAP_PROGRESS_COPY } from '@/config/ui_config';

// `user` is optional: without a wallet the route is quoted with placeholder
// addresses so "You receive" always shows an amount.
export type UseBridgeQuoteArgs = Partial<BridgeRoute> & { enabled?: boolean };

type ReadyArgs = Omit<BridgeRoute, 'user'> & { user?: string; enabled?: boolean };

const argsReady = (a: UseBridgeQuoteArgs): a is ReadyArgs => {
  if (!a.fromChain || !a.toChain || !a.fromToken || !a.toToken) return false;
  if (!a.amount || Number(a.amount) <= 0) return false;
  if (a.fromChain === a.toChain && a.fromToken.address === a.toToken.address) return false;
  return true;
};

const placeholderFor = (chain: ActiveChainKey): string =>
  QUOTE_PLACEHOLDER_ADDRESSES[getActiveChain(chain).vmType === 'svm' ? 'svm' : 'evm'];

/** Fills missing wallet addresses with placeholders; flags the quote as display-only if it did. */
const quotableRoute = (a: ReadyArgs): { route: BridgeRoute; estimateOnly: boolean } => {
  const crossVm = getActiveChain(a.fromChain).vmType !== getActiveChain(a.toChain).vmType;
  const user = a.user ?? placeholderFor(a.fromChain);
  // Same-VM routes default the recipient to `user`, so only cross-VM needs one.
  const recipient = a.recipient ?? (crossVm ? placeholderFor(a.toChain) : undefined);
  const route: BridgeRoute = {
    fromChain: a.fromChain,
    toChain: a.toChain,
    fromToken: a.fromToken,
    toToken: a.toToken,
    amount: a.amount,
    user,
    recipient,
  };
  return { route, estimateOnly: !a.user || (crossVm && !a.recipient) };
};

const errorMessage = (err: unknown): string => {
  if (err instanceof RelayApiError) return `Relay API ${err.status}: ${err.body || err.message}`;
  return (err as Error)?.message || SWAP_PROGRESS_COPY.unknownError;
};

const relayErrorCode = (err: RelayApiError): string | undefined => {
  try {
    return (JSON.parse(err.body) as { errorCode?: string }).errorCode;
  } catch {
    return undefined;
  }
};

/** True when no provider can execute the pair at any amount. */
const isUnavailable = (err: unknown): boolean => {
  if (err instanceof BridgeQuoteError) return err.code === 'unavailable';
  if (err instanceof RelayApiError) {
    const code = relayErrorCode(err);
    return code !== undefined && RELAY_UNAVAILABLE_ERROR_CODES.includes(code);
  }
  return false;
};

/** False when the route goes through Relay but Relay doesn't list one of its chains. */
const relayServesRoute = async (providerId: BridgeProviderId, route: BridgeRoute): Promise<boolean> => {
  if (providerId !== 'relay') return true;
  const from = getActiveChain(route.fromChain);
  const to = getActiveChain(route.toChain);
  const [fromOk, toOk] = await Promise.all([
    isRelayChainSupported(from.isTestnet, from.relayChainId),
    isRelayChainSupported(to.isTestnet, to.relayChainId),
  ]);
  return fromOk && toOk;
};

/** "Bridging A from X to Y…" when the symbols match, else "Swapping A on X for B on Y…". */
const unavailableMessage = (route: BridgeRoute): string => {
  const fromChain = getActiveChain(route.fromChain).displayName;
  const toChain = getActiveChain(route.toChain).displayName;
  const from = route.fromToken.symbol;
  const to = route.toToken.symbol;
  return from.toUpperCase() === to.toUpperCase()
    ? QUOTE_UNAVAILABLE_COPY.bridge(from, fromChain, toChain)
    : QUOTE_UNAVAILABLE_COPY.swap(from, fromChain, to, toChain);
};

/**
 * Debounced, auto-refreshing quote for whichever provider the router picks.
 * Same lifecycle the Relay-only hook had: abort superseded requests, keep the
 * previous quote visible while refreshing, refresh on a timer. A price-based
 * estimate runs alongside every fetch and is shown if the quote fails, unless
 * the pair is unavailable (no provider can execute it), which shows no amount.
 */
export const useBridgeQuote = (
  args: UseBridgeQuoteArgs
): { state: BridgeQuoteState; providerId: BridgeProviderId } => {
  const [state, setState] = useState<BridgeQuoteState>({ kind: 'idle' });
  // Bumped by the refresh timer so the fetch effect re-runs with unchanged inputs.
  const [refreshTick, setRefreshTick] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const lastKey = useRef<string>('');

  const enabled = args.enabled !== false && argsReady(args);
  const providerId: BridgeProviderId =
    args.fromChain && args.toChain
      ? selectProviderId({
          fromChain: args.fromChain,
          toChain: args.toChain,
          fromToken: args.fromToken,
          toToken: args.toToken,
        })
      : 'relay';
  const timings = QUOTE_TIMINGS[providerId];

  useEffect(() => {
    if (!enabled || !argsReady(args)) {
      lastKey.current = '';
      setState({ kind: 'idle' });
      return;
    }
    const key = JSON.stringify({
      p: providerId,
      user: args.user,
      from: args.fromChain,
      to: args.toChain,
      ft: args.fromToken?.address,
      tt: args.toToken?.address,
      amt: args.amount,
      rcp: args.recipient,
    });
    if (key === lastKey.current && state.kind === 'ready') return;
    lastKey.current = key;

    const ac = new AbortController();
    abortRef.current?.abort();
    abortRef.current = ac;

    setState((prev) =>
      prev.kind === 'ready'
        ? { kind: 'loading', previous: prev.quote }
        : prev.kind === 'error' && prev.previous
          ? { kind: 'loading', previous: prev.previous }
          : { kind: 'loading' }
    );

    const { route, estimateOnly } = quotableRoute(args);
    const debounce = setTimeout(async () => {
      // A token with no contract on its chain, or a chain Relay doesn't
      // serve, can never be executed.
      if (route.fromToken.virtual || route.toToken.virtual || !(await relayServesRoute(providerId, route))) {
        if (ac.signal.aborted) return;
        setState({ kind: 'error', message: unavailableMessage(route), code: 'unavailable' });
        return;
      }
      if (ac.signal.aborted) return;
      // Started alongside the quote, but only shown if the quote fails for a
      // reason other than the pair being unavailable.
      const estimatePromise = estimateOutput(route, PROVIDER_FEE_BPS[providerId], ac.signal).catch(
        () => undefined
      );
      try {
        const provider = await loadProvider(providerId);
        const quote = await provider.quote(route, ac.signal);
        if (ac.signal.aborted) return;
        setState({ kind: 'ready', quote: { ...quote, estimateOnly }, fetchedAt: Date.now() });
      } catch (err) {
        if (ac.signal.aborted) return;
        if (isUnavailable(err)) {
          setState({ kind: 'error', message: unavailableMessage(route), code: 'unavailable' });
          return;
        }
        const estimate = await estimatePromise;
        if (ac.signal.aborted) return;
        setState((prev) => ({
          kind: 'error',
          message: errorMessage(err),
          code: err instanceof BridgeQuoteError ? err.code : undefined,
          previous: prev.kind === 'ready' ? prev.quote : undefined,
          estimate,
        }));
      }
    }, timings.debounceMs);

    return () => {
      clearTimeout(debounce);
      ac.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    enabled,
    providerId,
    args.user,
    args.fromChain,
    args.toChain,
    args.fromToken?.address,
    args.toToken?.address,
    args.amount,
    args.recipient,
    refreshTick,
  ]);

  const fetchedAt = state.kind === 'ready' ? state.fetchedAt : 0;
  useEffect(() => {
    if (!fetchedAt) return;
    const id = setTimeout(() => {
      lastKey.current = '';
      setRefreshTick((t) => t + 1);
    }, timings.refreshMs);
    return () => clearTimeout(id);
  }, [fetchedAt, timings.refreshMs]);

  return { state, providerId };
};
