// Values behind the "You receive" estimate: wallet-less quotes and the
// price-based fallback used when no provider can quote a route.

import { RELAY_CHAIN_INFO } from './chain_info';
import { NATIVE_EVM_ADDRESS, NATIVE_SOL_ADDRESS } from './relay_config';
import * as ethTokens from './token_info/eth_tokens';

// Relay and Wormhole both need a valid sender address to quote. Before a wallet
// is connected we quote with these placeholders. A quote built with them is
// marked `estimateOnly` and can never be executed.
export const QUOTE_PLACEHOLDER_ADDRESSES = {
  evm: '0x000000000000000000000000000000000000dEaD',
  svm: 'CbKGgVKLJFWLxsHtD2Q8z4DgPMLMjnzx8ncTpGgB4Avs',
} as const;

// Testnet tokens have no market price, so they are priced through their
// mainnet counterpart, matched by symbol (uppercase).
export const MAINNET_PRICE_REFERENCES: Record<string, { relayChainId: number; address: string }> = {
  ETH: { relayChainId: RELAY_CHAIN_INFO.ethereum.chainId, address: NATIVE_EVM_ADDRESS },
  WETH: { relayChainId: RELAY_CHAIN_INFO.ethereum.chainId, address: ethTokens.WETH.address },
  USDC: { relayChainId: RELAY_CHAIN_INFO.ethereum.chainId, address: ethTokens.USDC.address },
  USDT: { relayChainId: RELAY_CHAIN_INFO.ethereum.chainId, address: ethTokens.USDT.address },
  DAI: { relayChainId: RELAY_CHAIN_INFO.ethereum.chainId, address: ethTokens.DAI.address },
  SOL: { relayChainId: RELAY_CHAIN_INFO.solana.chainId, address: NATIVE_SOL_ADDRESS },
};

// USD prices for tokens with no market anywhere (Relay has no price for them).
// Matched by symbol (uppercase). These win over any looked-up price.
// TODO(product): placeholders. Set real reference prices before relying on them.
export const MANUAL_TOKEN_USD_PRICES: Record<string, number> = {
  BION: 0.01,
  BRDGTST: 0.01,
};

// How long a looked-up USD price is reused before fetching it again.
export const ESTIMATE_PRICE_CACHE_MS = 60_000;

// Significant digits shown for a price-based estimate.
export const ESTIMATE_SIGNIFICANT_DIGITS = 6;
