'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useConnectModal } from '@rainbow-me/rainbowkit';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { ChainSelector } from './chain-selector';
import { TokenSelector } from './token-selector';
import { QuoteSummary } from './quote-summary';
import { SwapProgress } from './swap-progress';
import { NttRedeemPanel } from './ntt-redeem-panel';
import { Switch } from '@/components/ui/switch';
import { getActiveChain, getDefaultChainPair, type ActiveChainKey } from '@/config/active_chains';
import {
  findLocalCounterpart,
  getNativeToken,
  makeVirtualToken,
  type TokenInfo,
} from '@/config/token_info';
import { useCounterpartToken } from '@/hooks/use-counterpart-token';
import {
  BRIDGE_BUTTON_COPY,
  BRIDGE_CARD_COPY,
  NTT_REDEEM_COPY,
  NTT_STATUS_COPY,
  QUOTE_ESTIMATE_COPY,
  STATUS_COPY,
  SWAP_PROGRESS_COPY,
  TEST_MODE_COPY,
} from '@/config/ui_config';
import { NTT_TRIMMED_DECIMALS } from '@/config/ntt_config';
import { useBridgeQuote } from '@/hooks/use-bridge-quote';
import { formatTokenAmount, useTokenBalance } from '@/hooks/use-token-balance';
import { useActiveChains, useNetworkMode } from '@/lib/network/network-mode';
import { useActiveWallet, useWalletForChain } from '@/lib/wallets/use-active-wallet';
import { useEvmSigner, useSvmSigner } from '@/lib/wallets/signers';
import { loadProvider } from '@/lib/bridge/router';
import {
  isTerminalProgress,
  type BridgeProgress,
  type BridgeProvider,
  type BridgeReceipt,
  type BridgeSigners,
} from '@/lib/bridge/types';
import { findNttChainEntry, getNttChains, getNttTokenInfo } from '@/lib/ntt/registry';
import { listPendingNtt, type PendingNttTransfer } from '@/lib/ntt/pending';
import type { NttHistoryItem } from '@/lib/ntt/history';
import { toBaseUnits } from '@/lib/relay/quote';

type Flight = { provider: BridgeProvider; receipt: BridgeReceipt; toChain: ActiveChainKey };

const errorMessage = (err: unknown): string =>
  (err as Error)?.message || SWAP_PROGRESS_COPY.unknownError;

const failureProgress = (err: unknown): BridgeProgress => ({
  kind: 'failure',
  copy: STATUS_COPY.failure,
  message: errorMessage(err),
  links: [],
});

const amountPattern = (maxDecimals: number): RegExp =>
  maxDecimals > 0 ? new RegExp(`^\\d*(?:\\.\\d{0,${maxDecimals}})?$`) : /^\d*$/;

const truncateDecimals = (value: string, maxDecimals: number): string => {
  const [whole, frac] = value.split('.');
  if (frac === undefined || frac.length <= maxDecimals) return value;
  return maxDecimals > 0 ? `${whole}.${frac.slice(0, maxDecimals)}` : whole;
};

export function BridgeCard() {
  const { testMode, setTestMode, toggleVisible } = useNetworkMode();
  const chains = useActiveChains();
  const initialPair = getDefaultChainPair(testMode);

  const [fromChain, setFromChain] = useState<ActiveChainKey>(initialPair.from);
  const [toChain, setToChain] = useState<ActiveChainKey>(initialPair.to);
  const [fromToken, setFromToken] = useState<TokenInfo | null>(() => getNativeToken(initialPair.from));
  const [toToken, setToToken] = useState<TokenInfo | null>(() => getNativeToken(initialPair.to));
  const [amount, setAmount] = useState('');
  const [progress, setProgress] = useState<BridgeProgress>({ kind: 'awaiting' });
  const [progressOpen, setProgressOpen] = useState(false);
  const [busy, setBusy] = useState(false); // executing or tracking
  const [redeeming, setRedeeming] = useState(false);
  const flightRef = useRef<Flight | null>(null);

  const wallets = useActiveWallet();
  const originWallet = useWalletForChain(fromChain);
  const destWallet = useWalletForChain(toChain);
  // Redeem happens on the in-flight transfer's destination, which can differ
  // from the selected pair (e.g. a transfer resumed from an earlier visit).
  const flightToChain = flightRef.current?.toChain ?? toChain;
  const redeemWallet = useWalletForChain(flightToChain);
  const evmSigner = useEvmSigner();
  const svmSigner = useSvmSigner();
  const signers = useMemo<BridgeSigners>(
    () => ({
      evm: evmSigner,
      svm: svmSigner,
      evmAddress: wallets.evm.address,
      svmAddress: wallets.svm.address,
    }),
    [evmSigner, svmSigner, wallets.evm.address, wallets.svm.address]
  );

  // Flipping Test Mode resets the card to that mode's defaults.
  const modeRef = useRef(testMode);
  useEffect(() => {
    if (modeRef.current === testMode) return;
    modeRef.current = testMode;
    const pair = getDefaultChainPair(testMode);
    setFromChain(pair.from);
    setToChain(pair.to);
    setFromToken(getNativeToken(pair.from));
    setToToken(getNativeToken(pair.to));
    setAmount('');
  }, [testMode]);

  // ---- Token pairing ----
  // Any token can go to any token on another chain: the same token is a bridge,
  // a different one a cross-chain swap. Picking an NTT token on the From side
  // pre-fills its peer on the To side (a bridge), but the To side stays free.
  const fromNtt = findNttChainEntry(fromChain, fromToken?.address);
  const nttSymbol = fromNtt?.symbol;
  const inMode = useCallback((k: ActiveChainKey) => chains.some((c) => c.key === k), [chains]);

  // Peer chain + token for an NTT token anchored on `anchor`, preferring `preferred`.
  const nttPeer = useCallback(
    (symbol: string, anchor: ActiveChainKey, preferred: ActiveChainKey) => {
      const peers = getNttChains(symbol).filter((k) => k !== anchor && inMode(k));
      const chain = peers.includes(preferred) ? preferred : peers[0];
      const token = chain ? getNttTokenInfo(chain, symbol) : undefined;
      return chain && token ? { chain, token } : undefined;
    },
    [inMode]
  );

  const onFromTokenSelect = (t: TokenInfo) => {
    setFromToken(t);
    const match = findNttChainEntry(fromChain, t.address);
    if (match) {
      const peer = nttPeer(match.symbol, fromChain, toChain);
      if (peer) {
        setToChain(peer.chain);
        setToToken(peer.token);
      }
    }
  };

  const onToTokenSelect = (t: TokenInfo) => setToToken(t);

  // The From token on the To chain, pinned first in the To list so the same
  // token can always be picked (a bridge).
  const counterpart = useCounterpartToken(fromToken, toChain);

  // Relay's search can find a real contract after a virtual stand-in was picked.
  useEffect(() => {
    if (toToken?.virtual && counterpart && !counterpart.virtual && counterpart.symbol === toToken.symbol) {
      setToToken(counterpart);
    }
  }, [toToken, counterpart]);

  // Keep the same token when a side moves to another chain, so it can be
  // bridged as-is. Where the chain has no such token: the From side falls back
  // to the native token; the To side keeps it as a virtual stand-in.
  const carryToken = (token: TokenInfo | null, chain: ActiveChainKey, keepVirtual: boolean): TokenInfo => {
    if (!token) return getNativeToken(chain);
    const found = findLocalCounterpart(chain, token.symbol);
    if (found) return { ...found, symbol: token.symbol };
    return keepVirtual ? makeVirtualToken(token) : getNativeToken(chain);
  };

  // Picking the other side's chain flips the two sides instead.
  const onChainFromChange = (next: ActiveChainKey) => {
    if (next === fromChain) return;
    if (next === toChain) return swapSides();
    setFromChain(next);
    setFromToken(carryToken(fromToken, next, false));
  };

  const onChainToChange = (next: ActiveChainKey) => {
    if (next === toChain) return;
    if (next === fromChain) return swapSides();
    setToChain(next);
    setToToken(carryToken(toToken, next, true));
  };

  function swapSides() {
    setFromChain(toChain);
    setToChain(fromChain);
    setFromToken(toToken);
    setToToken(fromToken);
  }

  // ---- Quote ----
  const { state: quoteState, providerId } = useBridgeQuote({
    fromChain,
    toChain,
    fromToken: fromToken ?? undefined,
    toToken: toToken ?? undefined,
    amount,
    user: originWallet.address,
    recipient: destWallet.address,
  });
  // The NTT token on an NTT route (both sides the same NTT token); otherwise undefined.
  const nttRouteSymbol = providerId === 'ntt' ? nttSymbol : undefined;

  // ---- Amount precision: NTT trims to 8 decimals on the wire ----
  const maxDecimals = useMemo(() => {
    const decimals = fromToken?.decimals ?? 18;
    return nttRouteSymbol ? Math.min(NTT_TRIMMED_DECIMALS, decimals) : decimals;
  }, [fromToken?.decimals, nttRouteSymbol]);

  useEffect(() => {
    setAmount((a) => truncateDecimals(a, maxDecimals));
  }, [maxDecimals]);

  const { openConnectModal } = useConnectModal();
  const solanaModal = useWalletModal();

  const fromBalance = useTokenBalance(fromChain, fromToken);
  const nativeBalance = useTokenBalance(fromChain, getNativeToken(fromChain));

  const amountUnits = useMemo(() => {
    if (!fromToken || !amount) return 0n;
    try {
      return toBaseUnits(amount, fromToken.decimals ?? 18);
    } catch {
      return 0n;
    }
  }, [amount, fromToken]);

  // Full wallet balance, rounded down to the decimals the amount field accepts.
  const maxAmount =
    fromToken && fromBalance.raw !== null && fromBalance.raw > 0n
      ? formatTokenAmount(fromBalance.raw, fromToken.decimals ?? 18, maxDecimals)
      : null;

  const insufficientBalance =
    fromBalance.raw !== null && !fromBalance.loading && amountUnits > fromBalance.raw;

  const requiredNative = quoteState.kind === 'ready' ? quoteState.quote.requiredNativeRaw : undefined;
  const fromIsNative = fromToken?.address === getNativeToken(fromChain).address;
  const insufficientGas =
    requiredNative !== undefined &&
    nativeBalance.raw !== null &&
    !nativeBalance.loading &&
    nativeBalance.raw < requiredNative + (fromIsNative ? amountUnits : 0n);

  const buttonState = useMemo<{
    label: string;
    disabled: boolean;
    action: 'connect' | 'swap';
    connectVm?: 'evm' | 'svm'; // which wallet menu a 'connect' click opens
  }>(() => {
    const connectFor = (chain: ActiveChainKey) => {
      const vm: 'evm' | 'svm' = getActiveChain(chain).vmType === 'svm' ? 'svm' : 'evm';
      return {
        label: vm === 'svm' ? BRIDGE_BUTTON_COPY.connectSolana : BRIDGE_BUTTON_COPY.connectEvm,
        disabled: false,
        action: 'connect' as const,
        connectVm: vm,
      };
    };
    // An unavailable pair can't run with any wallet, so don't ask for one.
    if (quoteState.kind === 'error' && quoteState.code === 'unavailable') {
      return { label: BRIDGE_BUTTON_COPY.noRoute, disabled: true, action: 'swap' };
    }
    if (!originWallet.isConnected) return connectFor(fromChain);
    if (!destWallet.isConnected && getActiveChain(toChain).vmType !== getActiveChain(fromChain).vmType) {
      return connectFor(toChain);
    }
    if (!fromToken || !toToken) return { label: BRIDGE_BUTTON_COPY.selectTokens, disabled: true, action: 'swap' };
    if (!amount || Number(amount) <= 0) return { label: BRIDGE_BUTTON_COPY.enterAmount, disabled: true, action: 'swap' };
    if (insufficientBalance) return { label: BRIDGE_BUTTON_COPY.insufficientBalance, disabled: true, action: 'swap' };
    if (quoteState.kind === 'loading') return { label: BRIDGE_BUTTON_COPY.fetchingQuote, disabled: true, action: 'swap' };
    if (quoteState.kind === 'error') {
      return {
        label:
          quoteState.code === 'capacity'
            ? BRIDGE_BUTTON_COPY.exceedsCapacity
            : quoteState.estimate
              ? BRIDGE_BUTTON_COPY.noRoute
              : BRIDGE_BUTTON_COPY.quoteFailed,
        disabled: true,
        action: 'swap',
      };
    }
    if (quoteState.kind !== 'ready') return { label: BRIDGE_BUTTON_COPY.awaitingQuote, disabled: true, action: 'swap' };
    // A wallet-less quote is replaced as soon as the wallet's address reaches the hook.
    if (quoteState.quote.estimateOnly) {
      return { label: BRIDGE_BUTTON_COPY.fetchingQuote, disabled: true, action: 'swap' };
    }
    if (insufficientGas) return { label: BRIDGE_BUTTON_COPY.insufficientGas, disabled: true, action: 'swap' };
    return {
      label:
        providerId === 'ntt'
          ? BRIDGE_BUTTON_COPY.bridge(fromToken.symbol)
          : BRIDGE_BUTTON_COPY.swap(fromToken.symbol, toToken.symbol),
      disabled: false,
      action: 'swap',
    };
  }, [
    originWallet.isConnected,
    destWallet.isConnected,
    fromChain,
    toChain,
    fromToken,
    toToken,
    amount,
    insufficientBalance,
    insufficientGas,
    quoteState,
    providerId,
  ]);

  // ---- Execution + tracking ----
  const runTrack = useCallback(async (flight: Flight) => {
    flightRef.current = flight;
    setBusy(true);
    try {
      const final = await flight.provider.track(flight.receipt, setProgress);
      setProgress(final);
    } catch (err) {
      setProgress(failureProgress(err));
    } finally {
      setBusy(false);
    }
  }, []);

  const handleSwap = async () => {
    if (quoteState.kind !== 'ready' || quoteState.quote.estimateOnly) return;
    const quote = quoteState.quote;
    setProgressOpen(true);
    setProgress({ kind: 'executing', label: SWAP_PROGRESS_COPY.confirmInWallet });
    setBusy(true);
    let flight: Flight;
    try {
      const provider = await loadProvider(quote.provider);
      const receipt = await provider.execute(quote, signers, setProgress);
      flight = { provider, receipt, toChain: quote.route.toChain };
    } catch (err) {
      setProgress(failureProgress(err));
      setBusy(false);
      return;
    }
    await runTrack(flight);
  };

  const [redeemError, setRedeemError] = useState<string | undefined>();
  const handleRedeem = async () => {
    const flight = flightRef.current;
    if (!flight?.provider.redeem) return;
    setProgressOpen(true);
    setRedeeming(true);
    setRedeemError(undefined);
    try {
      await flight.provider.redeem(flight.receipt, signers, setProgress);
      if (!busy) void runTrack(flight); // tracking had already stopped; pick it back up
    } catch (err) {
      setRedeemError(errorMessage(err));
    } finally {
      setRedeeming(false);
    }
  };

  // Resume NTT transfers started in an earlier session (per viewer, per mode).
  useEffect(() => {
    if (flightRef.current) return;
    const pending = listPendingNtt(testMode ? 'Testnet' : 'Mainnet');
    if (!pending.length) return;
    const latest = [...pending].sort((a, b) => b.startedAt - a.startedAt)[0];
    let cancelled = false;
    (async () => {
      const provider = await loadProvider('ntt');
      if (cancelled || !provider.resume || flightRef.current) return;
      const receipt = await provider.resume(latest);
      if (cancelled) return;
      setProgressOpen(true);
      setProgress({ kind: 'tracking', stage: 0, copy: NTT_STATUS_COPY.sourceInitiated, links: [] });
      await runTrack({ provider, receipt, toChain: latest.toChain });
    })().catch(() => {
      // A broken record just doesn't resume.
    });
    return () => {
      cancelled = true;
    };
  }, [testMode, runTrack]);

  // Destination-side redeem for a sent-but-undelivered NTT transfer.
  const network = testMode ? 'Testnet' : 'Mainnet';
  const latestPendingTxid = useMemo(() => {
    if (!nttRouteSymbol) return undefined;
    return listPendingNtt(network)
      .filter((p) => p.symbol === nttRouteSymbol && p.fromChain === fromChain && p.toChain === toChain)
      .sort((a, b) => b.startedAt - a.startedAt)[0]?.txid;
    // `busy` re-reads storage after a transfer starts or finishes.
  }, [nttRouteSymbol, network, fromChain, toChain, busy]);

  const historyAddresses = useMemo(
    () => [wallets.evm.address, wallets.svm.address].filter((a): a is string => Boolean(a)),
    [wallets.evm.address, wallets.svm.address]
  );
  const connectedVms = useMemo(
    () => ({ evm: wallets.evm.isConnected, svm: wallets.svm.isConnected }),
    [wallets.evm.isConnected, wallets.svm.isConnected]
  );

  const handleRedeemByTx = (txid: string) => {
    if (!nttRouteSymbol) return;
    void runRedeemByTx({ symbol: nttRouteSymbol, network, fromChain, toChain, txid, startedAt: Date.now() });
  };

  const handleRedeemHistoryItem = (item: NttHistoryItem) => {
    void runRedeemByTx({
      symbol: item.symbol,
      network: item.network,
      fromChain: item.fromChain,
      toChain: item.toChain,
      txid: item.txid,
      startedAt: Date.now(),
    });
  };

  const runRedeemByTx = async (record: PendingNttTransfer) => {
    if (busy) return;
    setProgressOpen(true);
    setRedeemError(undefined);
    setProgress({ kind: 'executing', label: NTT_REDEEM_COPY.lookingUp });
    setBusy(true);
    setRedeeming(true);
    let flight: Flight;
    try {
      const provider = await loadProvider('ntt');
      if (!provider.redeemByTx) throw new Error(SWAP_PROGRESS_COPY.unknownError);
      const receipt = await provider.redeemByTx(record, signers, setProgress);
      flight = { provider, receipt, toChain: record.toChain };
    } catch (err) {
      setProgress(failureProgress(err));
      setBusy(false);
      return;
    } finally {
      setRedeeming(false);
    }
    await runTrack(flight);
  };

  // An NTT transfer becomes redeemable once Guardians sign it; the primary
  // button then switches to "Redeem" for that transfer.
  const redeemReady =
    !redeeming &&
    Boolean(flightRef.current?.provider.redeem) &&
    (progress.kind === 'tracking' || progress.kind === 'failure') &&
    Boolean(progress.canRedeem);

  const primary = useMemo<{ label: string; disabled: boolean; spinning: boolean }>(() => {
    if (redeeming) return { label: BRIDGE_BUTTON_COPY.redeeming, disabled: true, spinning: true };
    if (redeemReady) {
      return redeemWallet.isConnected
        ? { label: BRIDGE_BUTTON_COPY.redeem, disabled: false, spinning: false }
        : {
            label: BRIDGE_BUTTON_COPY.connectToRedeem(getActiveChain(flightToChain).vmType),
            disabled: true,
            spinning: false,
          };
    }
    if (busy) return { label: BRIDGE_CARD_COPY.bridging, disabled: true, spinning: true };
    return { label: buttonState.label, disabled: buttonState.disabled, spinning: false };
  }, [redeeming, redeemReady, redeemWallet.isConnected, flightToChain, busy, buttonState]);

  const onButtonClick = () => {
    if (primary.disabled) return;
    if (redeemReady) {
      handleRedeem();
      return;
    }
    if (buttonState.action === 'connect') {
      // Open the same wallet menu as the matching header connect button.
      if (buttonState.connectVm === 'svm') solanaModal.setVisible(true);
      else openConnectModal?.();
      return;
    }
    handleSwap();
  };

  const onCloseProgress = () => {
    setProgressOpen(false);
    if (isTerminalProgress(progress)) {
      setProgress({ kind: 'awaiting' });
      setRedeemError(undefined);
      flightRef.current = null;
    }
  };

  // Real quote first; while it loads, the previous quote; if it fails, the
  // price-based estimate (absent when the pair is unavailable).
  const approx = (estimate?: string) =>
    estimate ? `${QUOTE_ESTIMATE_COPY.approxPrefix}${estimate}` : undefined;
  const outputDisplay =
    quoteState.kind === 'ready'
      ? quoteState.quote.outputAmountFormatted
      : quoteState.kind === 'loading'
        ? (quoteState.previous?.outputAmountFormatted ?? '0')
        : quoteState.kind === 'error'
          ? (approx(quoteState.estimate) ?? '0')
          : '0';

  const showPhantomHint =
    testMode &&
    (getActiveChain(fromChain).vmType === 'svm' || getActiveChain(toChain).vmType === 'svm');

  return (
    <div className="w-full max-w-4xl mx-auto">
      {/* No overflow-hidden here, so open dropdowns can extend past the card;
          any element holding [data-dropdown-open] lifts the card above later content. */}
      <div className="relative glass-card rounded-2xl has-[[data-dropdown-open]]:z-30">
        <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-px bg-primary shadow-[0_0_30px_8px_rgba(74,108,247,0.25)]" />
        </div>

        <div className="p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-4 sm:mb-6">
            <div className="flex items-center gap-2">
              <h2 className="text-foreground text-lg font-semibold">{BRIDGE_CARD_COPY.title}</h2>
              <div
                className={`px-2 py-0.5 glass-panel rounded-md text-[10px] font-medium uppercase tracking-wider ${
                  testMode ? 'text-amber-300 border border-amber-400/30' : 'text-primary'
                }`}
              >
                {testMode ? TEST_MODE_COPY.testnetBadge : TEST_MODE_COPY.liveBadge}
              </div>
            </div>
            <div className="flex items-center gap-3 sm:gap-4">
              {toggleVisible && (
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                  <span className="font-medium">{TEST_MODE_COPY.label}</span>
                  <Switch
                    checked={testMode}
                    onCheckedChange={setTestMode}
                    disabled={busy || redeeming || redeemReady}
                    aria-label={TEST_MODE_COPY.label}
                    className="data-[state=checked]:bg-amber-400"
                  />
                  <span
                    className={`w-6 font-semibold tabular-nums ${testMode ? 'text-amber-300' : ''}`}
                  >
                    {testMode ? TEST_MODE_COPY.on : TEST_MODE_COPY.off}
                  </span>
                </label>
              )}
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                {TEST_MODE_COPY.operational}
              </div>
            </div>
          </div>

          {showPhantomHint && (
            <p className="-mt-2 mb-4 text-[11px] text-amber-200/80">{TEST_MODE_COPY.phantomHint}</p>
          )}

          <div className="flex flex-col md:flex-row items-stretch gap-3">
            <div className="relative flex-1 min-w-0 glass-panel rounded-xl p-4 space-y-4 has-[[data-dropdown-open]]:z-30">
              <ChainSelector
                label={BRIDGE_CARD_COPY.fromLabel}
                chains={chains}
                selectedChain={fromChain}
                onSelect={onChainFromChange}
              />
              <TokenSelector
                label={BRIDGE_CARD_COPY.tokenLabel}
                chain={fromChain}
                selected={fromToken}
                onSelect={onFromTokenSelect}
              />
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
                    {BRIDGE_CARD_COPY.amountLabel}
                  </span>
                  {fromBalance.formatted !== null && (
                    <span className="text-[11px] text-muted-foreground tabular-nums truncate ml-2">
                      {fromBalance.formatted} {fromToken?.symbol ?? ''}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 glass-inner rounded-lg px-4 py-3 focus-within:border-primary/40 transition-colors">
                  <input
                    inputMode="decimal"
                    type="text"
                    placeholder={BRIDGE_CARD_COPY.amountPlaceholder}
                    value={amount}
                    onChange={(e) => {
                      const v = e.target.value.replace(/,/g, '.');
                      if (v === '' || amountPattern(maxDecimals).test(v)) setAmount(v);
                    }}
                    className="flex-1 bg-transparent text-foreground text-lg font-medium outline-none placeholder:text-muted-foreground/40 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => maxAmount && setAmount(maxAmount)}
                    disabled={!maxAmount || busy || redeeming}
                    aria-label={BRIDGE_CARD_COPY.maxAria}
                    className="shrink-0 px-2 py-0.5 rounded-md border border-primary/40 text-[11px] font-semibold uppercase tracking-wider text-primary hover:border-primary transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {BRIDGE_CARD_COPY.max}
                  </button>
                  <span className="text-sm text-muted-foreground font-medium">
                    {fromToken?.symbol ?? ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center md:self-center">
              <button
                type="button"
                onClick={swapSides}
                className="w-10 h-10 rounded-xl glass-card border border-white/10 flex items-center justify-center hover:border-primary/50 transition-all duration-200 cursor-pointer group"
                aria-label={BRIDGE_CARD_COPY.swapSidesAria}
              >
                <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors md:rotate-0 rotate-90" />
              </button>
            </div>

            <div className="relative flex-1 min-w-0 glass-panel rounded-xl p-4 space-y-4 has-[[data-dropdown-open]]:z-30">
              <ChainSelector
                label={BRIDGE_CARD_COPY.toLabel}
                chains={chains}
                selectedChain={toChain}
                onSelect={onChainToChange}
              />
              <TokenSelector
                label={BRIDGE_CARD_COPY.tokenLabel}
                chain={toChain}
                selected={toToken}
                onSelect={onToTokenSelect}
                pinned={counterpart}
              />
              <div>
                <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider block mb-2">
                  {BRIDGE_CARD_COPY.receiveLabel}
                </span>
                <div className="flex items-center gap-3 glass-inner rounded-lg px-4 py-3 min-h-[52px]">
                  <span className="flex-1 text-foreground text-lg font-medium tabular-nums truncate">
                    {outputDisplay}
                  </span>
                  <span className="text-sm text-muted-foreground font-medium">
                    {toToken?.symbol ?? ''}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <QuoteSummary state={quoteState} providerId={providerId} />

          <button
            type="button"
            onClick={onButtonClick}
            disabled={primary.disabled}
            className="w-full mt-5 py-3.5 rounded-xl font-semibold text-sm transition-all duration-300 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 glass-button text-white hover:shadow-[0_0_40px_rgba(74,108,247,0.35)] active:scale-[0.98]"
          >
            {primary.spinning ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                {primary.label}
              </span>
            ) : (
              primary.label
            )}
          </button>

          {(busy || redeemReady) && !progressOpen && (
            <button
              type="button"
              onClick={() => setProgressOpen(true)}
              className="w-full mt-2 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              {SWAP_PROGRESS_COPY.viewStatus}
            </button>
          )}

          {nttRouteSymbol && (
            <div className="mt-3">
              <NttRedeemPanel
                fromChain={fromChain}
                toChain={toChain}
                network={network}
                defaultTxid={latestPendingTxid}
                destConnected={destWallet.isConnected}
                addresses={historyAddresses}
                connectedVms={connectedVms}
                busy={busy || redeeming}
                onRedeem={handleRedeemByTx}
                onRedeemItem={handleRedeemHistoryItem}
              />
            </div>
          )}
        </div>
      </div>

      <SwapProgress
        open={progressOpen}
        state={progress}
        onClose={onCloseProgress}
        onRedeem={handleRedeem}
        redeeming={redeeming}
        redeemError={redeemError}
      />
    </div>
  );
}
