import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-ethers";
import "@nomicfoundation/hardhat-chai-matchers";

// Rete di prova locale (RNF12): un nodo Hardhat sulla porta 8545, chainId 31337.
// Gli account sono quelli predefiniti di Hardhat, generati dalla frase
// "test test ... junk": non hanno valore reale e servono solo alla demo.
const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.28",
    settings: { optimizer: { enabled: true, runs: 200 } },
  },
  networks: {
    hardhat: { chainId: 31337 },
    localhost: { url: process.env.MINE_RPC_URL ?? "http://127.0.0.1:8545", chainId: 31337 },
  },
  mocha: { timeout: 120000 },
};

export default config;
