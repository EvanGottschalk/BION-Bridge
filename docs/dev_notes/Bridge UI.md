# Bridge UI

> **Updated by plan 2 (NTT + Test Mode).** Some details below have changed:
> - `BridgeCard` now uses `useBridgeQuote` and the provider-neutral `BridgeProgress`, not `useRelayQuote` / `SwapProgressUiState`.
> - Chains come from `useActiveChains()`.
> - The header has the Test Mode toggle.
> - ~~NTT tokens lock the To side.~~ Removed (see the next note).
>
> See `NTT Bridging and Test Mode.md`.

> **Any-token routing and constant estimates (2026-12-14).**
> - **No locks.** Any From token can go to any To token on another chain. The same token is a bridge, a different token is a cross-chain swap. Picking an NTT token on the From side still pre-fills its peer on the To side, but the To token and chain stay selectable. The router uses NTT only when both sides are the same NTT token; everything else goes to Relay.
> - **Chain changes keep the token.** Changing a side's chain keeps the same token symbol if that chain has it, and falls back to the native token if not. Picking the other side's chain flips the two sides (`swapSides`).
> - **Quotes without a wallet.** `useBridgeQuote` quotes with `QUOTE_PLACEHOLDER_ADDRESSES` (`config/estimate_config.ts`) when a wallet is missing. Such a quote is marked `estimateOnly` and is never executed.
> - **Price-based fallback.** Each fetch also runs `estimateOutput` (`lib/bridge/estimate.ts`): amount × USD price ratio × (1 − fee). Prices come from Relay `/currencies/token/price/v2`. Testnet tokens use `MAINNET_PRICE_REFERENCES`, and tokens with no market use `MANUAL_TOKEN_USD_PRICES`. The same symbol on both sides needs no prices. "You receive" shows `≈ estimate` only when the quote fails for a recoverable reason (e.g. amount too low). In that case the button reads "No route available" and QuoteSummary shows an amber note with the provider error. While loading it shows the previous quote or 0.
> - **Unavailable pairs show no estimate (2026-12-17).** A pair no provider can execute gets error code `'unavailable'`, no estimate, a "No route available" button (even without a wallet), and an amber note from `QUOTE_UNAVAILABLE_COPY` (`config/ui_config.ts`): "Bridging A from X to Y is unavailable at this time." when the symbols match, else "Swapping A on X for B on Y is unavailable at this time." A pair is unavailable when either token is virtual, when a Relay route touches a chain missing from Relay's `/chains` list (`isRelayChainSupported`, e.g. Solana Devnet on Relay testnet), or when Relay returns an errorCode in `RELAY_UNAVAILABLE_ERROR_CODES` (`config/relay_config.ts`).
> - The Redeem-past-transfers panel and 8-decimal trimming apply only on an actual NTT route.
> - **The From token is always pickable on the To side.** `useCounterpartToken` pins it first in the To list, labelled with the From symbol. It looks in this order:
>   1. a local token with the same symbol, or one listed in `TOKEN_EQUIVALENTS` (`config/token_info/index.ts`; e.g. SOL is listed as "WSOL" on Base);
>   2. a Relay currency search hit with the exact symbol;
>   3. otherwise a **virtual** token (`TokenInfo.virtual`, e.g. SOL on Base Sepolia, where no SOL contract exists). A virtual token has no balance and is never quoted; picking it shows the "unavailable" note and no amount.

The frontend the user sees and interacts with: the page layout, the bridge card,
the chain and token pickers, the live quote, and the swap-progress modal. This
file documents what is on screen, how the pieces are wired together, and where
each literal value lives. Companion docs:

- `Connecting Web Wallets.md` — how wallet connection works.
- `Cross-chain Swaps and Bridging.md` — what happens after the user clicks Swap.

## 1. Page shell

The whole site is a single Next.js app-router page at `app/page.tsx`, plus two
legal sub-pages at `app/terms/page.tsx` and `app/privacy/page.tsx`. The shell is
identical on all of them:

```
GridBackground         components/bridge/grid-background.tsx
BridgeHeader           components/bridge/header.tsx
  └─ ConnectButton     components/bridge/connect-button.tsx
<main>
  ...page-specific content...
  BridgeFooter         components/bridge/footer.tsx
</main>
```

- **GridBackground** is a fixed, full-viewport decorative layer (faint grid +
  radial glows + a scanning line). Pointer events are disabled.
- **BridgeHeader** is right-aligned on all viewports. It renders the connect
  pills and, on `md+` viewports, the nav links from `NAV_LINKS`
  (`config/ui_config.ts`). Each link has a `visible` flag; only visible links
  show, on desktop and in the phone menu. Currently visible: Bridge, Faucet,
  and "Need a Wallet?" (Phantom's Chrome Web Store page). Hidden: "Powered by
  Aphid" and "BION Token" (the footer still shows both). Below `md`, a menu button (`MobileNav`,
  `components/bridge/mobile-nav.tsx`) after the pills opens the same links in
  a dropdown that spans the header with 16px gutters, like the wallet menu. It
  closes on outside click/tap, Escape, or choosing a link. Its aria labels are
  `MOBILE_NAV_COPY`. A link with a `badge` (currently Faucet → "NEW") shows a
  `NavBadge` tag (`components/bridge/nav-badge.tsx`): above the link on `md+`,
  beside it in the phone menu. Colors and wiggle interval are
  `NAV_BADGE_STYLE`; the wiggle keyframes are `.nav-badge` in
  `app/globals.css` (off under reduced motion).
- **BridgeFooter** renders "Powered by Aphid · BION Token · BION DAO" plus the
  legal links. Internal hrefs (e.g. `/terms`) use `next/link`; external hrefs
  use `<a target="_blank">`.

The home page (`app/page.tsx`) adds a hero (logo + tagline from
`BRIDGE_HERO_COPY`), the `BridgeCard`, and the `StatsBar`. The legal pages
substitute a long-form `LegalPage` shell — same background, header, and footer,
but with a centred article column.

## 2. The bridge card

`components/bridge/bridge-card.tsx` is the heart of the UI. It owns the entire
form state and orchestrates quoting and execution.

### 2.1 Layout

Two side-by-side panels with an arrow between them. On mobile the panels stack
vertically and the arrow rotates 90° — see the `rotate-90 md:rotate-0` class on
the swap-sides button (`bridge-card.tsx:237`).

```
[ From panel ]   ⇄   [ To panel ]
  ChainSelector        ChainSelector
  TokenSelector        TokenSelector
  Amount input         "You receive" (read-only)
                QuoteSummary
                [ primary action button ]
```

### 2.2 State

All form state is local React state inside `BridgeCard`:

| field        | type                  | source of truth                       |
|--------------|-----------------------|---------------------------------------|
| `fromChain`  | `ActiveChainKey`      | `useState`, default `'solana'`        |
| `toChain`    | `ActiveChainKey`      | `useState`, default `'base'`          |
| `fromToken`  | `TokenInfo \| null`   | `getNativeToken(fromChain)`           |
| `toToken`    | `TokenInfo \| null`   | `getNativeToken(toChain)`             |
| `amount`     | `string` (decimal)    | user input, validated by a regex      |
| `progress`   | `SwapProgressUiState` | drives the progress modal             |
| `progressOpen` | `boolean`           | shows/hides the progress modal        |

The amount input accepts only `^\d*(?:\.\d*)?$` and rewrites commas to dots so
European decimal input still works (`bridge-card.tsx:218`).

A **Max** button inside the From amount field fills it with the full wallet
balance of the selected token (`maxAmount`, from `useTokenBalance`'s raw
value), rounded down to the decimals the field accepts (8 on NTT routes). It is
disabled when the balance is unknown or zero, or while a transfer/redeem is in
flight. For a native token (ETH/SOL) it uses the whole balance, so the button
will read "Insufficient gas" until the user lowers the amount.

The gas check compares the native balance with the quote's
`requiredNativeRaw` (plus the amount when sending the native token). NTT sets
it to the Executor relay fee when that fee is paid in the native token; Relay
sets it to `fees.gas` (origin-chain gas) when that is quoted in the native token.

### 2.3 Three handlers worth knowing

- **`onChainFromChange` / `onChainToChange`** — if the new chain equals the
  other side's chain, they automatically swap rather than letting the user pick
  the same chain on both sides. They also reset the token to that chain's
  native token, because a token from the old chain is meaningless on the new
  one.
- **`swapSides`** — flips both chains and both tokens at once. This is the only
  way to keep the *same token* on both sides (useful for a pure bridge of, say,
  USDC).
- **`handleSwap`** — see "swap execution" below.

### 2.4 The primary action button

The button label and behaviour are derived in a single `useMemo` at
`bridge-card.tsx:74`. Priority order, top-down:

1. Origin wallet not connected → "Connect EVM/Solana wallet". Clicking it opens
   the same wallet menu as the matching header pill (RainbowKit for EVM, the
   Solana wallet-adapter modal for Solana).
2. Destination chain is a different VM type than the origin chain and the
   destination wallet isn't connected → "Connect EVM/Solana wallet" (same
   click behavior, for the destination chain's wallet).
   (Same-VM cross-chain swaps reuse the same wallet for both ends, so this
   check only fires when crossing the EVM↔SVM boundary.)
3. No token selected → disabled "Select tokens".
4. No / zero amount → disabled "Enter amount".
5. Quote is loading / errored / not yet ready → disabled with a corresponding
   label.
6. All systems go → enabled "Swap FROM → TO".

While the swap is mid-flight (`isBridging`) the button is disabled and shows a
spinner.

## 3. Selectors

### 3.1 ChainSelector

`components/bridge/chain-selector.tsx` is a dropdown driven entirely by
`ACTIVE_CHAINS` from `config/active_chains.ts`. To add or remove a chain from
the UI, edit that array — nothing in this component needs to change.

Network icons are the chain's gas-token image. `ChainIcon`
(`components/bridge/chain-icons.tsx`) loads `TOKEN_ICON_URL(chain.iconSymbol)`,
i.e. `src/image/tokens/webp/64px/<iconSymbol>.webp`: `ETH`, `BASE`, `SOL` on
both mainnet and testnets (no separate "Test" icons). If the image fails
to load it falls back to the built-in SVG picked by `iconKey`. It is used in the
network dropdowns and the header wallet pills (Solana pill: the current mode's
Solana chain; EVM pill: the connected chain, or the mode's first EVM chain
before connecting). A new chain needs an `ActiveChain` entry with both fields
and a webp icon in each size folder.

Icon sizes live in `ICON_SIZES_PX` (`config/ui_config.ts`), in CSS pixels:
`walletChain` (header wallet buttons), `dropdownChain` (network selectors and
their lists), `dropdownToken` (open token list) and `dropdownTokenSelected`
(closed token selector). `ChainIcon` and `TokenIcon` take a `size` prop and
apply it as inline width/height.

The selected-chain match is `find ... ?? ACTIVE_CHAINS[0]` so an unknown key
falls back to the first chain instead of crashing.

**Dropdowns must not be clipped.** The bridge card has no `overflow-hidden`
(its top glow line is clipped by its own inner layer instead). Glass panels use
`backdrop-filter`, which makes each one its own stacking context, so an open
dropdown could still be painted over by later panels. To prevent that, the chain
and token selectors set `data-dropdown-open` on their root while open, and the
card and both From/To panels carry `has-[[data-dropdown-open]]:z-30`, which
lifts whichever one holds the open list. Keep both in place when adding new
dropdowns inside the card.

### 3.2 TokenSelector

`components/bridge/token-selector.tsx` is more involved. Per chain it shows
**one flat list with no section headers**, in this order:

1. **Featured tokens** — `FEATURED_TOKENS_BY_CHAIN` in
   `config/token_info/index.ts`, so the curated ones (ETH/USDC/USDT/…) sit at
   the top.
2. **The rest of the local tokens** — every other token defined under
   `config/token_info/*` for that chain. Featured and local tokens are filtered
   against the search query (symbol, name, or exact address match).
3. **Remote results from Relay**, appended to the same list — when the query is ≥ 2 characters, debounced
   by `RELAY_TOKEN_SEARCH_DEBOUNCE_MS` (250 ms), we hit
   `relayApi.searchCurrencies` (`POST /currencies/v2`) with
   `useExternalSearch: true` and `limit: RELAY_TOKEN_SEARCH_LIMIT` (20). Any
   result whose address already exists locally is filtered out so we don't
   render duplicates.

Each row uses `useTokenBalance` (see §5) to show the connected wallet's balance
on the right. The "balance" column shows `…` while loading, the formatted
amount when known, or `—` when no wallet is connected for that chain.

The button face is a custom dropdown rather than a native `<select>` because it
needs to render the token icon + symbol + name. Click-outside-to-close is
implemented manually via a `mousedown` listener bound to `document`.

### 3.3 TokenIcon

`components/bridge/token-icon.tsx` tries icon sources in order and falls back
to the next one on `<img onError>`:

1. **Local** — a Next.js route handler at `app/token-icon/[symbol]/`, served
   from bundled assets under `src/image`. URL built by `TOKEN_ICON_URL` in
   `config/ui_config.ts`.
2. **logo.dev** — only if `NEXT_PUBLIC_LOGO_DEV_API_KEY` is set. Built by
   `TOKEN_ICON_LOGO_DEV_URL`, returns WEBP at 128px retina.
3. **Remote `logoURI`** — what Relay returned for that token.
4. **Placeholder** — a circular badge showing the first three letters of the
   symbol.

The `useEffect` resetting `tierIndex` is important: switching tokens must reset
the fallback chain or you'll get the previous token's placeholder.

## 4. Quote display

`components/bridge/quote-summary.tsx` renders three pieces:

1. A header strip with app-fee percentage (derived from `RELAY_APP_FEE_BPS` in
   `config/relay_config.ts` — 50 bps = 0.5%), ETA from
   `details.timeEstimate`, and "Secured by Relay".
2. A loading / error / fetching banner depending on `QuoteState.kind`.
3. A two-column key/value grid: rate, output USD value, gas, relayer fee, app
   fee, price impact, slippage. Every row is conditionally rendered — if Relay
   didn't return that field, the row is skipped rather than rendering "—".

The card preserves the *previous* quote during refetches so the user doesn't
see the output amount snap back to `0` every 20 s when the quote auto-refreshes
(`use-relay-quote.ts:56`). See `Cross-chain Swaps and Bridging.md` for the
quote lifecycle.

## 5. Token balances

`hooks/use-token-balance.ts` is a single hook that abstracts EVM vs Solana
balance fetching:

- **EVM** — delegates to wagmi's `useBalance`. Native ETH passes `token:
  undefined` and lets wagmi read the native balance; ERC-20s pass the token
  address. Cached for 15 s.
- **Solana** — manual. Native SOL uses `connection.getBalance` (returns
  lamports). SPL tokens use `getParsedTokenAccountsByOwner` and sum across all
  associated token accounts for that mint (a user can have more than one ATA
  per mint, e.g. via 2022 / non-2022 token programs). On error we set the
  balance to `0n` rather than `null` to avoid the UI permanently showing `…`.

`formatTokenAmount` (exported from the same file) is a precision-safe BigInt
formatter used by both the selector rows and the wallet account modal.

## 6. Swap execution UI

The handler is `handleSwap` (`bridge-card.tsx:112`). It:

1. Opens the progress modal in `executing` state with the copy "Confirm the
   transactions in your wallet."
2. Calls `executeSteps` (from `lib/relay/execute.ts`) with the quote's steps,
   both signers, and an `onProgress` callback that updates the modal copy as
   each transaction is broadcast.
3. After execution returns a `requestId`, calls `pollStatus` (from
   `lib/relay/status.ts`). The poller invokes `onUpdate` once per second; we
   forward those into the `polling` UI state.
4. Maps the terminal `RelayStatus` onto one of `success`, `refunded`, or
   `failure` UI states.

The implementation details of the execution and polling layer belong in
`Cross-chain Swaps and Bridging.md` — this file just documents the UI surface.

### 6.1 SwapProgress modal

`components/bridge/swap-progress.tsx` is a portal-style overlay (fixed,
`z-[100]`, click-outside to close) that renders five elements:

- A status icon — checkmark on success, X on failure or refund, spinner during
  the in-flight states.
- Title + body, looked up in `STATUS_COPY` (`config/ui_config.ts`) keyed by the
  `RelayStatus`. The title for in-flight steps comes from the `executing`
  label set by `BridgeCard` (e.g. "Transaction broadcast. Waiting for solver…").
- A four-segment progress bar driven by `STAGE_ORDER = ['waiting', 'pending',
  'submitted', 'success']`. Each segment fills when its stage is reached.
- Explorer links for `inTxHashes[0]` (origin) and `txHashes[0]` (destination),
  built via `buildExplorerTxUrl` in `config/active_chains.ts`.
- A "Done" button on terminal states.

Closing the modal mid-flight only hides it — execution continues in the
background; the `BridgeCard` button is locked while `isBridging` is true.
Closing in a terminal state resets the `progress` state back to `awaiting`.

## 7. Stats bar

`components/bridge/stats-bar.tsx` is currently a feature-flagged placeholder.
Each stat in `STATS_DISPLAY` (`config/ui_config.ts`) has a `displayMode` of
either `'hidden'` or `'string'`. Hidden stats are filtered out; if all three
are hidden, the component renders `null` (no empty container). When the real
indexer-backed feed lands, add a `'live'` display mode and a number source.

## 8. Wallet account modal

`components/bridge/wallet-account-modal.tsx` is the account menu that **drops
down from** a connected pill (no centered overlay). Clicking the pill toggles
it; a click/tap outside the pill + menu, or Escape, closes it. On `sm`+ it is
right-aligned under the pill (`w-72`); on phones the pill wrapper is not
positioned, so the menu anchors to the header and spans it with 16px gutters.
Clicking the **wallet icon** copies the address (it briefly turns into a check
mark), and clicking the **address** opens the wallet on that chain's explorer in
a new tab (`buildExplorerAddressUrl`, so Solana Devnet gets `?cluster=devnet`).
It shows the truncated address, the native
balance on that chain (via `useTokenBalance`), a "Copy Address" button with a
~1.6 s feedback animation (`WALLET_COPY_FEEDBACK_MS`), and a "Disconnect"
button. The connect-pill components in `connect-button.tsx` own this modal's
state — see `Connecting Web Wallets.md` for how it integrates with RainbowKit
and the Solana wallet adapter.

## 9. Config paradigm (mandatory)

Per `CLAUDE.md` rule #1, every literal in this UI lives in `config/*.ts`:

- Copy, labels, brand colours, theme: `config/ui_config.ts`.
- Legal page copy: `config/legal_config.ts`.
- Active chain set, RPC URLs, explorer URLs, native token decimals:
  `config/active_chains.ts` + `config/chain_info.ts`.
- Token lists: `config/token_info/*`.
- Relay API endpoints, debounce/refresh timings, app-fee bps:
  `config/relay_config.ts`.
- Fee recipient address, fee priority table: `config/fees_config.ts`.

When adding a new screen or component, never inline a string, hex colour, URL,
or numeric threshold — add it to the appropriate config file and import it.

## 10. Responsive breakpoints

Mobile-first Tailwind. Breakpoints actually used in the UI:

- **No prefix** = mobile baseline. Bridge panels stack, header nav links move
  into the `MobileNav` menu.
- **`sm`** (640px+) — connect-pill labels become visible ("Connect EVM" vs
  just an icon).
- **`md`** (768px+) — bridge panels become side-by-side, swap arrow rotates to
  horizontal, header nav links appear.

There is no desktop-only fork of any component; everything scales from a single
mobile layout up.
