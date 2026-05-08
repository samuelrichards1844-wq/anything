import { clusterApiUrl, PublicKey } from "@solana/web3.js";

// Replace with your actual devnet mint address from Step 2
export const CELY_MINT_ADDRESS = "YOUR_DEVNET_MINT_ADDRESS_HERE";

export const SOLANA_NETWORK = "devnet";
export const SOLANA_ENDPOINT = clusterApiUrl("devnet");

// Placeholder program IDs — replace when smart contracts are deployed
export const STAKING_PROGRAM_ID   = "11111111111111111111111111111111"; // System program placeholder
export const GOVERNANCE_PROGRAM_ID = "11111111111111111111111111111111";

export const CELY_DECIMALS = 6;
export const LAMPORTS_PER_SOL = 1_000_000_000;

export function formatCely(amount: number): string {
  return (amount / Math.pow(10, CELY_DECIMALS)).toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function formatSol(lamports: number): string {
  return (lamports / LAMPORTS_PER_SOL).toFixed(4);
}