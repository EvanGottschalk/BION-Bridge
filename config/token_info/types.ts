export type TokenInfo = {
  symbol: string;
  name: string;
  address: string;
  decimals?: number;
  logoURI?: string;
  // No contract on this chain: shown so any token can be picked on the To side,
  // but only estimated, never quoted, executed, or balance-checked.
  virtual?: boolean;
};

/** Map of symbol (uppercase) to token info for a chain. Include WETH, USDC, and any other swapable tokens. */
export type ChainTokens = Record<string, TokenInfo>;