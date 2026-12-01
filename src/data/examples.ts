export interface ExampleToken {
  label: string;
  symbol: string;
  address: string;
  note: string;
}

export const EXAMPLE_TOKENS: ExampleToken[] = [
  {
    label: "SOL (Wrapped SOL)",
    symbol: "SOL",
    address: "So11111111111111111111111111111111111111112",
    note: "Token native Solana (wrapped) — benchmark sehat.",
  },
  {
    label: "USDC",
    symbol: "USDC",
    address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    note: "Stablecoin teregulasi — likuiditas besar.",
  },
  {
    label: "BONK",
    symbol: "BONK",
    address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    note: "Meme coin likuid — uji rubrik di token komunitas besar.",
  },
];
