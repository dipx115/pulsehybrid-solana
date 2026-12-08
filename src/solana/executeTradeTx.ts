import { Buffer } from 'buffer';
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import type { WalletContextState } from '@solana/wallet-adapter-react';

export const MEMO_PROGRAM_ID = new PublicKey(
  'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
);

export interface OnChainTradeResult {
  signature: string;
  explorerUrl: string;
}

export async function sendSolanaTradeReceipt({
  connection,
  publicKey,
  sendTransaction,
  memoPayload,
}: {
  connection: Connection;
  publicKey: PublicKey;
  sendTransaction: WalletContextState['sendTransaction'];
  memoPayload: string;
}): Promise<OnChainTradeResult> {
  const transaction = new Transaction();

  // 1,000 lamports (0.000001 SOL) self-transfer receipt to the connected wallet
  transaction.add(
    SystemProgram.transfer({
      fromPubkey: publicKey,
      toPubkey: publicKey,
      lamports: 1000,
    })
  );

  // Solana Memo instruction recording the exact trade payload
  transaction.add(
    new TransactionInstruction({
      keys: [{ pubkey: publicKey, isSigner: true, isWritable: true }],
      programId: MEMO_PROGRAM_ID,
      data: Buffer.from(memoPayload, 'utf-8'),
    })
  );

  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash('confirmed');

  transaction.feePayer = publicKey;
  transaction.recentBlockhash = blockhash;

  const signature = await sendTransaction(transaction, connection, {
    skipPreflight: false,
    preflightCommitment: 'confirmed',
  });

  await connection.confirmTransaction(
    {
      signature,
      blockhash,
      lastValidBlockHeight,
    },
    'confirmed'
  );

  return {
    signature,
    explorerUrl: `https://solscan.io/tx/${signature}?cluster=devnet`,
  };
}
