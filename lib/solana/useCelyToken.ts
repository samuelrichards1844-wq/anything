"use client";

import { useEffect, useState, useCallback } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { getAssociatedTokenAddress, getAccount } from "@solana/spl-token";
import { CELY_MINT_ADDRESS, CELY_DECIMALS } from "./config";

export type SolanaWalletState = {
  connected:       boolean;
  address:         string | null;
  solBalance:      number;
  celyBalance:     number;
  celyUiBalance:   string;
  stakedCely:      number;
  loading:         boolean;
  error:           string | null;
  refreshBalances: () => void;
};

export function useCelyToken(): SolanaWalletState {
  const { connection }                       = useConnection();
  const { publicKey, connected }             = useWallet();
  const [solBalance,  setSolBalance]         = useState(0);
  const [celyBalance, setCelyBalance]        = useState(0);
  const [stakedCely,  setStakedCely]         = useState(0);
  const [loading,     setLoading]            = useState(false);
  const [error,       setError]              = useState<string | null>(null);

  const fetchBalances = useCallback(async () => {
    if (!publicKey || !connected) return;
    setLoading(true);
    setError(null);

    try {
      // SOL balance
      const lamports = await connection.getBalance(publicKey);
      setSolBalance(lamports / LAMPORTS_PER_SOL);

      // $CELY balance
      try {
        const mint    = new PublicKey(CELY_MINT_ADDRESS);
        const ataAddr = await getAssociatedTokenAddress(mint, publicKey);
        const ata     = await getAccount(connection, ataAddr);
        setCelyBalance(Number(ata.amount));
      } catch {
        // User doesn't have a $CELY token account yet — balance is 0
        setCelyBalance(0);
      }

    } catch (err) {
      setError("Failed to fetch balances. Check your connection.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [publicKey, connected, connection]);

  useEffect(() => {
    fetchBalances();
  }, [fetchBalances]);

  const celyUiBalance = (celyBalance / Math.pow(10, CELY_DECIMALS)).toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  return {
    connected,
    address:       publicKey?.toBase58() ?? null,
    solBalance,
    celyBalance,
    celyUiBalance,
    stakedCely,
    loading,
    error,
    refreshBalances: fetchBalances,
  };
}