import { useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletReadyState, type WalletName } from '@solana/wallet-adapter-base';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import { Check, Copy, ExternalLink, LogOut, RefreshCw, Wallet, X } from 'lucide-react';

interface WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  devnetBalanceSol: number | null;
  onRefreshBalance: () => Promise<void>;
  onAirdropSuccess: (sig: string) => void;
  onError: (msg: string) => void;
}

export function WalletModal({
  isOpen,
  onClose,
  devnetBalanceSol,
  onRefreshBalance,
  onAirdropSuccess,
  onError,
}: WalletModalProps) {
  const { wallets, wallet, select, connect, disconnect, connected, publicKey, connecting } =
    useWallet();
  const { connection } = useConnection();
  const [copied, setCopied] = useState(false);
  const [airdropping, setAirdropping] = useState(false);
  const [pendingWallet, setPendingWallet] = useState<WalletName | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setPendingWallet(null);
      return;
    }
    if (!pendingWallet || !wallet || wallet.adapter.name !== pendingWallet) {
      return;
    }

    setPendingWallet(null);
    let cancelled = false;
    const runConnect = async () => {
      try {
        await connect();
        if (!cancelled) {
          onClose();
        }
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error && err.message
              ? err.message
              : 'Wallet connection canceled';
          onError(message);
        }
      }
    };

    runConnect();
    return () => {
      cancelled = true;
    };
  }, [isOpen, pendingWallet, wallet, connect, onClose, onError]);

  if (!isOpen) return null;

  const shortKey = publicKey
    ? `${publicKey.toBase58().slice(0, 4)}...${publicKey.toBase58().slice(-4)}`
    : '';

  const handleCopy = async () => {
    if (!publicKey) return;
    await navigator.clipboard.writeText(publicKey.toBase58());
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSelectWallet = (targetWallet: (typeof wallets)[number]) => {
    const isReady =
      targetWallet.readyState === WalletReadyState.Installed ||
      targetWallet.readyState === WalletReadyState.Loadable;

    if (!isReady) {
      onError(
        `${targetWallet.adapter.name} extension not detected in this browser. Install it or continue trading in Demo Mode.`
      );
      return;
    }

    setPendingWallet(targetWallet.adapter.name);
    select(targetWallet.adapter.name);
  };

  const handleAirdrop = async () => {
    if (!publicKey) return;
    setAirdropping(true);
    try {
      const sig = await connection.requestAirdrop(publicKey, LAMPORTS_PER_SOL);
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
      await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');
      await onRefreshBalance();
      onAirdropSuccess(sig);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Devnet faucet rate-limited. Use Judge Demo Mode or faucet.solana.com.';
      onError(msg);
    } finally {
      setAirdropping(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#10151D] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#9945FF]/25 to-[#14F195]/20 border border-white/10">
              <Wallet className="h-5 w-5 text-[#14F195]" />
            </div>
            <div>
              <h2 id="wallet-modal-title" className="text-lg font-semibold text-white">
                {connected ? 'Solana Devnet Wallet' : 'Connect Solana Wallet'}
              </h2>
              <p className="text-xs text-slate-400">
                Network: api.devnet.solana.com
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
            aria-label="Close wallet dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {connected && publicKey ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-white/10 bg-[#090C10]/85 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Connected ({wallet?.adapter.name})</span>
                <button
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-200 hover:text-[#14F195] transition-colors"
                >
                  <span>{shortKey}</span>
                  {copied ? <Check className="h-3.5 w-3.5 text-[#14F195]" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="h-px bg-white/6" />
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Devnet Balance</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-base font-semibold text-white tabular-nums">
                    {devnetBalanceSol !== null ? `${devnetBalanceSol.toFixed(4)} SOL` : 'Loading...'}
                  </span>
                  <button
                    onClick={() => onRefreshBalance()}
                    className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                    aria-label="Refresh Devnet balance"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={handleAirdrop}
                disabled={airdropping}
                className="min-h-[44px] rounded-xl border border-[#14F195]/30 bg-[#14F195]/10 px-3 py-2.5 text-xs font-semibold text-[#14F195] hover:bg-[#14F195]/15 transition-colors disabled:opacity-50"
              >
                {airdropping ? 'Requesting...' : 'Airdrop 1 Devnet SOL'}
              </button>
              <button
                onClick={async () => {
                  await disconnect();
                  onClose();
                }}
                className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-rose-500/10 hover:text-rose-400 hover:border-rose-500/30 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Disconnect</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-2.5">
            {wallets.map((w) => {
              const isDetected =
                w.readyState === WalletReadyState.Installed ||
                w.readyState === WalletReadyState.Loadable;

              return (
                <div
                  key={w.adapter.name}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#090C10]/80 p-3.5 hover:border-[#14F195]/40 transition-colors"
                >
                  <button
                    onClick={() => handleSelectWallet(w)}
                    disabled={connecting || pendingWallet !== null}
                    className="flex flex-1 items-center gap-3 text-left min-h-[44px]"
                  >
                    {w.adapter.icon ? (
                      <img
                        src={w.adapter.icon}
                        alt={w.adapter.name}
                        className="h-8 w-8 rounded-lg"
                      />
                    ) : (
                      <div className="h-8 w-8 rounded-lg bg-white/10 flex items-center justify-center">
                        <Wallet className="h-4 w-4 text-slate-300" />
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {w.adapter.name}
                      </div>
                      <div className="text-xs text-slate-400">
                        {isDetected ? 'Extension detected · Ready on Devnet' : 'Click to connect or install'}
                      </div>
                    </div>
                  </button>
                  {!isDetected && (
                    <a
                      href={w.adapter.url}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-2 inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white hover:bg-white/5"
                    >
                      <span>Install</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              );
            })}

            <p className="pt-2 text-xs text-slate-400 leading-relaxed">
              Trades send a 1,000-lamport self-transfer receipt + Memo instruction on Devnet so your SOL stays in your wallet.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
