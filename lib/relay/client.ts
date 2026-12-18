import {
  relayApiBase,
  RELAY_QUOTE_PATH,
  RELAY_STATUS_PATH,
  RELAY_CURRENCIES_PATH,
  RELAY_CHAINS_PATH,
  RELAY_EXECUTE_PERMITS_PATH,
  RELAY_TOKEN_PRICE_PATH,
  relayAppFeesBalancePath,
  relayAppFeesClaimPath,
} from '@/config/relay_config';
import type {
  RelayQuoteRequest,
  RelayQuoteResponse,
  RelayStatusResponse,
  RelayCurrenciesRequest,
  RelayCurrencyListResponse,
  RelayChainsResponse,
} from './types';

class RelayApiError extends Error {
  constructor(public status: number, public body: string, message?: string) {
    super(message ?? `Relay API ${status}: ${body}`);
    this.name = 'RelayApiError';
  }
}

const buildHeaders = (init?: HeadersInit): Headers => {
  const h = new Headers(init);
  h.set('Content-Type', 'application/json');
  const key = process.env.NEXT_PUBLIC_RELAY_API_KEY;
  if (key) h.set('Authorization', `Bearer ${key}`);
  return h;
};

const ensureOk = async (res: Response): Promise<void> => {
  if (res.ok) return;
  const body = await res.text().catch(() => '');
  throw new RelayApiError(res.status, body);
};

const post = async <T>(
  base: string,
  path: string,
  body: unknown,
  signal?: AbortSignal
): Promise<T> => {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(body),
    signal,
  });
  await ensureOk(res);
  return (await res.json()) as T;
};

const get = async <T>(base: string, path: string, signal?: AbortSignal): Promise<T> => {
  const res = await fetch(`${base}${path}`, {
    method: 'GET',
    headers: buildHeaders(),
    signal,
  });
  await ensureOk(res);
  return (await res.json()) as T;
};

// Test Mode points every call at Relay's testnet API. Callers pick the client
// from the chain they're working with (ActiveChain.isTestnet).
const createRelayApi = (testnet: boolean) => {
  const base = relayApiBase(testnet);
  return {
    getQuote: (req: RelayQuoteRequest, signal?: AbortSignal) =>
      post<RelayQuoteResponse>(base, RELAY_QUOTE_PATH, req, signal),

    getStatus: (requestId: string, signal?: AbortSignal) =>
      get<RelayStatusResponse>(
        base,
        `${RELAY_STATUS_PATH}?requestId=${encodeURIComponent(requestId)}`,
        signal
      ),

    getChains: (signal?: AbortSignal) => get<RelayChainsResponse>(base, RELAY_CHAINS_PATH, signal),

    // USD price of one token. Relay returns the price as a string.
    getTokenPrice: (address: string, chainId: number, signal?: AbortSignal) =>
      get<{ price?: string | number }>(
        base,
        `${RELAY_TOKEN_PRICE_PATH}?address=${encodeURIComponent(address)}&chainId=${chainId}`,
        signal
      ),

    searchCurrencies: (req: RelayCurrenciesRequest, signal?: AbortSignal) =>
      post<RelayCurrencyListResponse>(base, RELAY_CURRENCIES_PATH, req, signal),

    getAppFeeBalances: (wallet: string, signal?: AbortSignal) =>
      get<unknown>(base, relayAppFeesBalancePath(wallet), signal),

    claimAppFees: (
      wallet: string,
      body: { chainId: number; currency: string; recipient: string; amount?: string },
      signal?: AbortSignal
    ) => post<unknown>(base, relayAppFeesClaimPath(wallet), body, signal),

    postPermit: (
      endpoint: string,
      body: { kind: string; requestId: string },
      signal?: AbortSignal
    ) => post<unknown>(base, endpoint || RELAY_EXECUTE_PERMITS_PATH, body, signal),
  };
};

export type RelayApi = ReturnType<typeof createRelayApi>;

const MAINNET_API = createRelayApi(false);
const TESTNET_API = createRelayApi(true);

export const getRelayApi = (testnet: boolean): RelayApi => (testnet ? TESTNET_API : MAINNET_API);

// Enabled chain ids per network, fetched once per page session. A failed fetch
// is dropped from the cache so the next call retries.
const enabledChainIds: Partial<Record<'mainnet' | 'testnet', Promise<Set<number>>>> = {};

/**
 * Whether Relay's chain list includes `chainId` and it is enabled. Resolves
 * true if the list can't be fetched, so a network hiccup never blocks a quote.
 */
export const isRelayChainSupported = async (testnet: boolean, chainId: number): Promise<boolean> => {
  const net = testnet ? 'testnet' : 'mainnet';
  enabledChainIds[net] ??= getRelayApi(testnet)
    .getChains()
    .then((r) => new Set(r.chains.filter((c) => !c.disabled).map((c) => c.id)));
  try {
    return (await enabledChainIds[net]).has(chainId);
  } catch {
    delete enabledChainIds[net];
    return true;
  }
};

/** Mainnet client, kept for callers that are mainnet-only (e.g. fee verification). */
export const relayApi = MAINNET_API;

export { RelayApiError };
