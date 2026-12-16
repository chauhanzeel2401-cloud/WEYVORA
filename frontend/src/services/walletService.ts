/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ethers } from 'ethers';
import { SEPOLIA_CONFIG } from './storage.ts';

export interface WalletState {
  isConnected: boolean;
  address: string | null;
  chainId: number | null;
  isSepolia: boolean;
  balance: string;
  error: string | null;
}

export type WalletListener = (state: WalletState) => void;

class WeyvoraWalletService {
  private state: WalletState = {
    isConnected: false,
    address: null,
    chainId: null,
    isSepolia: false,
    balance: '0.00',
    error: null,
  };

  private listeners: Set<WalletListener> = new Set();

  constructor() {
    this.initListeners();
  }

  public getState(): WalletState {
    return { ...this.state };
  }

  public subscribe(listener: WalletListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((fn) => fn(this.getState()));
  }

  public isEthereumAvailable(): boolean {
    return typeof window !== 'undefined' && Boolean((window as unknown as { ethereum?: unknown }).ethereum);
  }

  private initListeners(): void {
    if (!this.isEthereumAvailable()) return;
    const { ethereum } = window as unknown as { ethereum: { on?: (event: string, cb: (...args: unknown[]) => void) => void } };
    if (!ethereum || !ethereum.on) return;

    ethereum.on('accountsChanged', (accounts: unknown) => {
      const accList = accounts as string[];
      if (accList.length === 0) {
        this.state = {
          isConnected: false,
          address: null,
          chainId: this.state.chainId,
          isSepolia: this.state.isSepolia,
          balance: '0.00',
          error: null,
        };
      } else {
        this.state.address = accList[0];
        this.state.isConnected = true;
        this.updateBalance();
      }
      this.notify();
    });

    ethereum.on('chainChanged', (chainIdHex: unknown) => {
      const chainId = parseInt(chainIdHex as string, 16);
      this.state.chainId = chainId;
      this.state.isSepolia = chainId === SEPOLIA_CONFIG.chainId;
      this.updateBalance();
      this.notify();
    });
  }

  public async connect(): Promise<WalletState> {
    if (!this.isEthereumAvailable()) {
      this.state.error = 'No Ethereum browser wallet detected. Install MetaMask to connect.';
      this.notify();
      return this.getState();
    }

    try {
      const { ethereum } = window as unknown as { ethereum: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> } };
      const accounts = (await ethereum.request({ method: 'eth_requestAccounts' })) as string[];
      const chainIdHex = (await ethereum.request({ method: 'eth_chainId' })) as string;
      const chainId = parseInt(chainIdHex, 16);

      this.state = {
        isConnected: accounts.length > 0,
        address: accounts[0] || null,
        chainId,
        isSepolia: chainId === SEPOLIA_CONFIG.chainId,
        balance: '0.00',
        error: null,
      };

      await this.updateBalance();
      this.notify();
      return this.getState();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Wallet connection rejected.';
      this.state.error = message;
      this.notify();
      return this.getState();
    }
  }

  public async switchToSepolia(): Promise<boolean> {
    if (!this.isEthereumAvailable()) return false;
    const { ethereum } = window as unknown as { ethereum: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> } };

    try {
      await ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0xaa36a7' }], // 11155111 in hex
      });
      this.state.chainId = SEPOLIA_CONFIG.chainId;
      this.state.isSepolia = true;
      this.state.error = null;
      await this.updateBalance();
      this.notify();
      return true;
    } catch (switchError: unknown) {
      const errorObj = switchError as { code?: number };
      // Chain not added error code = 4902
      if (errorObj.code === 4902) {
        try {
          await ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: '0xaa36a7',
                chainName: 'Ethereum Sepolia',
                nativeCurrency: { name: 'Sepolia Ether', symbol: 'ETH', decimals: 18 },
                rpcUrls: ['https://rpc.sepolia.org'],
                blockExplorerUrls: ['https://sepolia.etherscan.io'],
              },
            ],
          });
          this.state.chainId = SEPOLIA_CONFIG.chainId;
          this.state.isSepolia = true;
          this.notify();
          return true;
        } catch {
          this.state.error = 'Failed to add Sepolia network to wallet.';
          this.notify();
          return false;
        }
      }
      this.state.error = 'Could not switch to Sepolia network.';
      this.notify();
      return false;
    }
  }

  public async updateBalance(): Promise<void> {
    if (!this.state.address || !this.isEthereumAvailable()) return;
    try {
      const provider = new ethers.BrowserProvider((window as unknown as { ethereum: ethers.Eip1193Provider }).ethereum);
      const balanceBig = await provider.getBalance(this.state.address);
      const ethVal = ethers.formatEther(balanceBig);
      this.state.balance = parseFloat(ethVal).toFixed(4);
      this.notify();
    } catch {
      // Non-fatal balance readout
    }
  }

  public disconnect(): void {
    this.state = {
      isConnected: false,
      address: null,
      chainId: null,
      isSepolia: false,
      balance: '0.00',
      error: null,
    };
    this.notify();
  }

  /**
   * Execute transaction on Ethereum Sepolia
   */
  public async submitSepoliaPayment(
    recipientAddress: string,
    amountStr: string,
    tokenAddress: string,
    decimals = 6
  ): Promise<{ success: boolean; txHash?: string; error?: string }> {
    if (!this.state.isConnected || !this.state.address) {
      return { success: false, error: 'Wallet not connected' };
    }
    if (!this.state.isSepolia) {
      return { success: false, error: 'Please switch your wallet to Ethereum Sepolia Testnet' };
    }

    try {
      const provider = new ethers.BrowserProvider((window as unknown as { ethereum: ethers.Eip1193Provider }).ethereum);
      const signer = await provider.getSigner();

      if (tokenAddress === '0x0000000000000000000000000000000000000000') {
        // Native Sepolia ETH payment
        const valueWei = ethers.parseEther(amountStr);
        const tx = await signer.sendTransaction({
          to: recipientAddress,
          value: valueWei,
        });
        const receipt = await tx.wait(1);
        return { success: true, txHash: receipt?.hash || tx.hash };
      } else {
        // ERC-20 Transfer
        const erc20Abi = [
          'function transfer(address to, uint256 amount) returns (bool)',
          'function decimals() view returns (uint8)',
        ];
        const tokenContract = new ethers.Contract(tokenAddress, erc20Abi, signer);
        const units = ethers.parseUnits(amountStr, decimals);
        const tx = await tokenContract.transfer(recipientAddress, units);
        const receipt = await tx.wait(1);
        return { success: true, txHash: receipt?.hash || tx.hash };
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Transaction failed or was rejected by user.';
      return { success: false, error: message };
    }
  }

  /**
   * Execute on-chain refund from merchant wallet to customer address on Ethereum Sepolia
   */
  public async submitSepoliaRefund(
    customerAddress: string,
    amountStr: string,
    tokenAddress: string,
    decimals = 6
  ): Promise<{ success: boolean; txHash?: string; error?: string }> {
    return this.submitSepoliaPayment(customerAddress, amountStr, tokenAddress, decimals);
  }
}

export const weyvoraWallet = new WeyvoraWalletService();
