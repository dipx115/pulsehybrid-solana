# PulseHybrid — Solana Memecoin Perps (2x–50x) & Sybil-Resistant Prediction Markets

**Built for the Solana Perps & Prediction Markets Hackathon**  
*Judged by World, Phoenix, and Solflare*

PulseHybrid is a mobile-first, dark-mode decentralized trading terminal on Solana that unifies **high-leverage memecoin perpetuals (2x–50x)** with **binary crypto event & social trader "Back / Fade" prediction markets**—protected against multi-account Sybil manipulation via World ID verification.

---

## Core Features

* **100+ Tradeable Solana Memecoins & Majors:** Searchable dropdown selector covering 100+ SPL tokens (`WIF`, `BONK`, `POPCAT`, `FARTCOIN`, `PNUT`, `GOAT`, `MOODENG`, `JUP`, `SOL`, `BTC`, and more) with live category filters.
* **Real-Time Oracle & DEX Pricing:** Streams live prices and 24h changes via **Pyth Network Hermes**, **DexScreener**, and **Jupiter Price API** so charts, orderbook spreads, liquidation prices, and unrealized P&L update in real time—even in Judge Demo Mode.
* **Custom Leverage Engine (2x–50x):** Traders can pick any custom leverage between `2x` and `50x` via slider, quick-snap presets, or direct numeric input, with real-time liquidation price calculation and high-leverage risk indicators.
* **Phoenix-Style Orderbook & Live Charting:** Interactive live price chart with horizontal entry and liquidation markers paired with a dynamic bid/ask depth orderbook.
* **Hybrid Prediction Markets & Social Trader Back/Fade:**
  * Binary `YES / NO` markets on Solana ecosystem and memecoin price milestones with dynamic probability shifts.
  * Social **Back / Fade** pools letting users bet on whether top on-chain memecoin perp traders will profit or get liquidated.
* **World ID Sybil Resistance:** Proof-of-personhood verification badge that unlocks `0%` maker fees on perps and prevents bot/multi-wallet manipulation in prediction pools.
* **Verifiable Solana Devnet Receipts & Instant Demo Mode:**
  * Connects seamlessly with **Solflare** and **Phantom** on Solana Devnet, writing immutable on-chain trade and prediction receipts via Solana Memo instructions with clickable **Solscan Devnet** links.
  * Includes an instant **$10,000 Demo Mode** so anyone can test live-priced 2x–50x trades and predictions with zero setup.

---

## Sponsor Integrations

* **Solflare:** Native wallet adapter integration for mobile and desktop signing on Solana Devnet.
* **Phoenix:** CLOB-inspired orderbook depth visualization, tight spread execution UX, and instant position management.
* **World (`World ID`):** Human verification layer gating zero-fee perp tiers and Sybil-resistant prediction markets.

---

## Tech Stack

* **Frontend:** React, TypeScript, Tailwind CSS
* **Solana SDK:** `@solana/web3.js`, `@solana/wallet-adapter-react`, Solana Memo Program
* **Market Data:** Pyth Network Hermes API, DexScreener API, Jupiter Price API

---

## Quick Start (Local Development)

```bash
git clone [https://github.com/dipx115/pulsehybrid-solana.git](https://github.com/dipx115/pulsehybrid-solana.git)
cd pulsehybrid-solana
npm install
npm run dev
```
