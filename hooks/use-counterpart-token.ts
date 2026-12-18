'use client';

import { useEffect, useMemo, useState } from 'react';
import { getActiveChain, type ActiveChainKey } from '@/config/active_chains';
import { findLocalCounterpart, makeVirtualToken, type TokenInfo } from '@/config/token_info';
import { RELAY_TOKEN_SEARCH_LIMIT } from '@/config/relay_config';
import { getRelayApi } from '@/lib/relay/client';

// The counterpart is labelled with the source token's symbol and icon, so
// "SOL" on Base is listed as SOL even though its contract is wrapped SOL.
const relabel = (counterpart: TokenInfo, source: TokenInfo): TokenInfo => ({
  ...counterpart,
  symbol: source.symbol,
  logoURI: source.logoURI ?? counterpart.logoURI,
});

/**
 * The From token's counterpart on `toChain`, so the same token can always be
 * picked on the To side. In order: a local token with the same symbol or a
 * listed equivalent, a Relay search hit with the exact symbol (verified first),
 * or a virtual stand-in that can only be estimated.
 */
export const useCounterpartToken = (
  fromToken: TokenInfo | null,
  toChain: ActiveChainKey
): TokenInfo | null => {
  const [remote, setRemote] = useState<{ key: string; token: TokenInfo } | null>(null);

  const local = fromToken && !fromToken.virtual ? findLocalCounterpart(toChain, fromToken.symbol) : undefined;
  const key = fromToken ? `${toChain}:${fromToken.symbol.toUpperCase()}` : '';

  useEffect(() => {
    if (!fromToken || local) return;
    const ac = new AbortController();
    const meta = getActiveChain(toChain);
    const symbol = fromToken.symbol.toUpperCase();
    getRelayApi(meta.isTestnet)
      .searchCurrencies(
        { term: fromToken.symbol, chainIds: [meta.relayChainId], limit: RELAY_TOKEN_SEARCH_LIMIT, useExternalSearch: true },
        ac.signal
      )
      .then((results) => {
        const hits = results.filter((c) => c.symbol.toUpperCase() === symbol);
        const best = hits.find((c) => c.metadata?.verified) ?? hits[0];
        if (!best || ac.signal.aborted) return;
        setRemote({
          key,
          token: {
            symbol: best.symbol,
            name: best.name,
            address: best.address,
            decimals: best.decimals,
            logoURI: best.metadata?.logoURI,
          },
        });
      })
      .catch(() => {
        // No search result: the virtual stand-in stays.
      });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, Boolean(local)]);

  const remoteToken = remote?.key === key ? remote.token : undefined;
  return useMemo(() => {
    if (!fromToken) return null;
    if (local) return relabel(local, fromToken);
    if (remoteToken) return relabel(remoteToken, fromToken);
    return makeVirtualToken(fromToken);
  }, [fromToken, local, remoteToken]);
};
