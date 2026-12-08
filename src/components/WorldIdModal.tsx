import { useState } from 'react';
import { CheckCircle2, Fingerprint, Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';

interface WorldIdModalProps {
  isOpen: boolean;
  isVerified: boolean;
  nullifierHash: string | null;
  onClose: () => void;
  onVerify: (hash: string) => void;
  onRevoke: () => void;
}

export function WorldIdModal({
  isOpen,
  isVerified,
  nullifierHash,
  onClose,
  onVerify,
  onRevoke,
}: WorldIdModalProps) {
  const [verifying, setVerifying] = useState(false);

  if (!isOpen) return null;

  const handleSimulateScan = () => {
    setVerifying(true);
    setTimeout(() => {
      const randomHex = Array.from({ length: 16 }, () =>
        Math.floor(Math.random() * 16).toString(16)
      ).join('');
      const hash = `0x${randomHex.slice(0, 6)}...${randomHex.slice(-4)}`;
      onVerify(hash);
      setVerifying(false);
    }, 850);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="world-id-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#0D111A] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#14F195]/20 to-[#9945FF]/25 border border-white/10">
              <Fingerprint className="h-5 w-5 text-[#14F195]" />
            </div>
            <div>
              <h2 id="world-id-title" className="text-lg font-semibold text-white">
                World ID Verification
              </h2>
              <p className="text-xs text-slate-400">
                Zero-knowledge proof of personhood
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-3 rounded-xl border border-white/[0.07] bg-[#06080D] p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Maker & Protocol Fees</span>
            <span className="font-mono font-semibold text-[#14F195] tabular-nums">
              0.00% <span className="text-xs text-slate-500 line-through">0.05%</span>
            </span>
          </div>
          <div className="h-px bg-white/[0.06]" />
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Sybil Protection</span>
            <span className="font-mono text-xs text-slate-200">
              ZK Nullifier Verified
            </span>
          </div>
          <div className="h-px bg-white/[0.06]" />
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Devnet Memo Tag</span>
            <span className="font-mono text-xs text-[#9945FF]">WORLD_VERIFIED</span>
          </div>
        </div>

        {isVerified ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-[#14F195]/30 bg-[#14F195]/10 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#14F195]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Verified Human · 0% Maker Fees</span>
              </div>
              <p className="mt-1.5 font-mono text-xs text-slate-300 tabular-nums">
                Nullifier: {nullifierHash}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={onClose}
                className="flex-1 min-h-[44px] rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/15 transition-colors"
              >
                Done
              </button>
              <button
                onClick={() => {
                  onRevoke();
                  onClose();
                }}
                className="min-h-[44px] rounded-xl border border-white/10 px-4 py-2.5 text-xs font-medium text-slate-400 hover:text-[#FF3B69] hover:border-[#FF3B69]/35 transition-colors"
              >
                Reset
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#06080D]/80 py-6 px-4 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/15 bg-gradient-to-b from-[#14F195]/10 to-transparent">
                {verifying ? (
                  <Loader2 className="h-7 w-7 animate-spin text-[#14F195]" />
                ) : (
                  <ShieldCheck className="h-7 w-7 text-slate-200" />
                )}
              </div>
              <p className="mt-3 text-sm font-medium text-slate-200">
                {verifying ? 'Generating ZK Proof...' : 'Verify Humanity Once'}
              </p>
              <p className="mt-1 text-xs text-slate-400 max-w-xs">
                Upgrade your account to Verified Human status for 0% maker fees across all Solana & memecoin perps.
              </p>
            </div>

            <button
              onClick={handleSimulateScan}
              disabled={verifying}
              className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#14F195] to-[#9945FF] px-4 py-3 text-sm font-semibold text-[#06080D] hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              <span>{verifying ? 'Verifying...' : 'Verify Human (World ID)'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
