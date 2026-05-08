"use client";

import { useCallback, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, Transaction } from "@solana/web3.js";
import {
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
  createTransferInstruction,
  getAccount,
} from "@solana/spl-token";
import { CELY_MINT_ADDRESS, CELY_DECIMALS } from "./config";

type TransferState = {
  sending:     boolean;
  txSignature: string | null;
  error:       string | null;
  sendCely:    (recipientAddress: string, amount: number) => Promise<boolean>;
};

export function useCelyTransfer(): TransferState {
  const { connection }            = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const [sending,     setSending]     = useState(false);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [error,       setError]       = useState<string | null>(null);

  const sendCely = useCallback(async (
    recipientAddress: string,
    amount: number // in UI units (e.g. 100 = 100 $CELY)
  ): Promise<boolean> => {
    if (!publicKey) { setError("Wallet not connected"); return false; }
    setSending(true);
    setError(null);
    setTxSignature(null);

    try {
      const mint          = new PublicKey(CELY_MINT_ADDRESS);
      const recipient     = new PublicKey(recipientAddress);
      const rawAmount     = BigInt(Math.round(amount * Math.pow(10, CELY_DECIMALS)));

      // Sender's token account
      const senderAta     = await getAssociatedTokenAddress(mint, publicKey);

      // Recipient's token account
      const recipientAta  = await getAssociatedTokenAddress(mint, recipient);

      const tx = new Transaction();

      // Create recipient ATA if it doesn't exist
      try {
        await getAccount(connection, recipientAta);
      } catch {
        tx.add(
          createAssociatedTokenAccountInstruction(
            publicKey,     // payer
            recipientAta,  // ATA to create
            recipient,     // owner
            mint           // token mint
          )
        );
      }

      // Add transfer instruction
      tx.add(
        createTransferInstruction(
          senderAta,    // source
          recipientAta, // destination
          publicKey,    // owner
          rawAmount     // amount in raw units
        )
      );

      const { blockhash } = await connection.getLatestBlockhash();
      tx.recentBlockhash  = blockhash;
      tx.feePayer         = publicKey;

      const signature = await sendTransaction(tx, connection);

      // Confirm transaction
      await connection.confirmTransaction(signature, "confirmed");

      setTxSignature(signature);
      setSending(false);
      return true;

    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Transaction failed";
      setError(msg);
      setSending(false);
      return false;
    }
  }, [publicKey, connection, sendTransaction]);

  return { sending, txSignature, error, sendCely };
}