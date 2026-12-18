// Price-based output estimate, used when no provider can quote a route (e.g.
// Solana Devnet, which Relay's testnet API doesn't support, or a token with no
// liquidity). Shown as "≈ amount" in "You receive"; it can't be executed.

import { getActiveChain, type ActiveChainKey } from '@/config/active_chains';
import type { TokenInfo } from '@/config/token_info';
import {
  ESTIMATE_PRICE_CACHE_MS,
  ESTIMATE_SIGNIFICANT_DIGITS,
  MAINNET_PRICE_REFERENCES,
  MANUAL_TOKEN_USD_PRICES,
} from '@/config/estimate_config';
import { getRelayApi } from '@/lib/relay/client';
import type { BridgeRoute } from './types';

type PriceSource =
  | { kind: 'manual'; price: number }
  | { kind: 'relay'; relayChainId: number; address: string };

const priceCache = new Map<string, { price: number; at: number }>();

const priceSource = (chain: ActiveChainKey, token: TokenInfo): PriceSource | undefined => {
  const symbol = token.symbol.toUpperCase();
  const manual = MANUAL_TOKEN_USD_PRICES[symbol];
  if (manual !== undefined) return { kind: 'manual', price: manual };
  const meta = getActiveChain(chain);
  if (!meta.isTestnet && !token.virtual) return { kind: 'relay', relayChainId: meta.relayChainId, address: token.address };
  const ref = MAINNET_PRICE_REFERENCES[symbol];
  return ref ? { kind: 'relay', ...ref } : undefined;
};

const usdPrice = async (
  chain: ActiveChainKey,
  token: TokenInfo,
  signal: AbortSignal
): Promise<number | undefined> => {
  const source = priceSource(chain, token);
  if (!source) return undefined;
  if (source.kind === 'manual') return source.price;

  // Price sources are always mainnet (testnet tokens map to mainnet references).
  const key = `${source.relayChainId}:${source.address}`;
  const cached = priceCache.get(key);
  if (cached && Date.now() - cached.at < ESTIMATE_PRICE_CACHE_MS) return cached.price;
  try {
    const resp = await getRelayApi(false).getTokenPrice(source.address, source.relayChainId, signal);
    const price = Number(resp.price);
    if (!Number.isFinite(price) || price <= 0) return undefined;
    priceCache.set(key, { price, at: Date.now() });
    return price;
  } catch {
    return undefined;
  }
};

const formatEstimate = (value: number): string =>
  value.toLocaleString('en-US', {
    maximumSignificantDigits: ESTIMATE_SIGNIFICANT_DIGITS,
    useGrouping: false,
  });

/**
 * Estimated output in human units, net of our fee. The same token on both sides
 * (a bridge) needs no prices. Undefined when a price is missing.
 */
export const estimateOutput = async (
  route: Pick<BridgeRoute, 'fromChain' | 'toChain' | 'fromToken' | 'toToken' | 'amount'>,
  feeBps: number,
  signal: AbortSignal
): Promise<string | undefined> => {
  const amount = Number(route.amount);
  if (!Number.isFinite(amount) || amount <= 0) return undefined;

  let ratio = 1;
  if (route.fromToken.symbol.toUpperCase() !== route.toToken.symbol.toUpperCase()) {
    const [fromPrice, toPrice] = await Promise.all([
      usdPrice(route.fromChain, route.fromToken, signal),
      usdPrice(route.toChain, route.toToken, signal),
    ]);
    if (!fromPrice || !toPrice) return undefined;
    ratio = fromPrice / toPrice;
  }
  return formatEstimate(amount * ratio * (1 - feeBps / 10_000));
};
