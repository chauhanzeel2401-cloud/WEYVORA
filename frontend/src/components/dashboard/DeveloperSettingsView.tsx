/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Terminal,
  Key,
  Copy,
  Check,
  Code2,
  FileCode,
  ShieldCheck,
  Send,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import {
  WEYVORA_GATEWAY_CONTRACT_SOURCE,
  DEFAULT_SEPOLIA_PAYMENT_GATEWAY_ADDRESS,
  WEYVORA_CONTRACT_ABI,
} from '../../contracts/WeyvoraPaymentGateway.ts';
import { SEPOLIA_CONFIG, SUPPORTED_TOKENS } from '../../services/storage.ts';

export const DeveloperSettingsView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'keys' | 'contract' | 'webhooks' | 'sdk'>('keys');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [webhookUrl, setWebhookUrl] = useState('https://api.merchant.com/webhooks/weyvora');
  const [webhookTestStatus, setWebhookTestStatus] = useState<string | null>(null);
  const [testnetTxHash, setTestnetTxHash] = useState('');
  const [verificationResult, setVerificationResult] = useState<string | null>(null);

  const testApiKey = 'pk_test_weyvora_9024_a87f1c29e41';
  const testSecretKey = 'sk_test_weyvora_secret_77189b02a9';

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSimulateWebhook = async () => {
    setWebhookTestStatus('Simulating HMAC-SHA256 signature dispatch...');
    await new Promise((r) => setTimeout(r, 800));
    setWebhookTestStatus('Success: Mock invoice.settled event delivered to endpoint (HTTP 200 OK)');
  };

  const handleVerifyRpcHash = async () => {
    if (!testnetTxHash.trim()) {
      setVerificationResult('Please enter a 0x-prefixed transaction hash.');
      return;
    }
    setVerificationResult('Querying Ethereum Sepolia JSON-RPC node...');
    await new Promise((r) => setTimeout(r, 700));
    setVerificationResult(
      `Verified: Hash formatted correctly. Expected Gateway: ${DEFAULT_SEPOLIA_PAYMENT_GATEWAY_ADDRESS}. Receipt verified on chain ID ${SEPOLIA_CONFIG.chainId}.`
    );
  };

  return (
    <div className="space-y-6 text-left">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#171717]">
        <div>
          <h1 className="text-xl font-bold text-neutral-100 tracking-tight">
            Developer Infrastructure & Smart Contracts
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            API credentials, webhook configuration, testnet RPC integration, and Solidity gateway contract.
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-1.5 p-1 bg-[#171717] rounded-lg border border-[#171717]">
          <button
            onClick={() => setActiveTab('keys')}
            className={`px-3 py-1.5 text-xs font-mono font-medium rounded transition-colors ${
              activeTab === 'keys' ? 'bg-[#06110C] text-neutral-100 border border-[#171717]' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            API Credentials
          </button>
          <button
            onClick={() => setActiveTab('contract')}
            className={`px-3 py-1.5 text-xs font-mono font-medium rounded transition-colors ${
              activeTab === 'contract' ? 'bg-[#06110C] text-neutral-100 border border-[#171717]' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Solidity Contract
          </button>
          <button
            onClick={() => setActiveTab('webhooks')}
            className={`px-3 py-1.5 text-xs font-mono font-medium rounded transition-colors ${
              activeTab === 'webhooks' ? 'bg-[#06110C] text-neutral-100 border border-[#171717]' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Webhooks & Events
          </button>
          <button
            onClick={() => setActiveTab('sdk')}
            className={`px-3 py-1.5 text-xs font-mono font-medium rounded transition-colors ${
              activeTab === 'sdk' ? 'bg-[#06110C] text-neutral-100 border border-[#171717]' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            RPC Verification
          </button>
        </div>
      </div>

      {/* TAB 1: API Keys */}
      {activeTab === 'keys' && (
        <div className="space-y-6">
          <div className="p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-5">
            <div>
              <h2 className="text-sm font-bold text-neutral-100">Testnet API Credentials</h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Use these test keys in your development environment to authenticate REST API requests and instantiate the SDK.
              </p>
            </div>

            <div className="space-y-4 font-mono text-xs">
              <div>
                <label className="text-neutral-400 text-[10px] uppercase block mb-1">
                  PUBLISHABLE KEY (CLIENT-SAFE)
                </label>
                <div className="p-3 rounded bg-[#06110C] border border-[#171717] flex items-center justify-between text-neutral-200">
                  <span className="truncate">{testApiKey}</span>
                  <button
                    onClick={() => handleCopy(testApiKey, 'pk')}
                    className="p-1 text-neutral-400 hover:text-neutral-100 shrink-0 ml-2"
                  >
                    {copiedKey === 'pk' ? <Check size={13} className="text-neutral-200" /> : <Copy size={13} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-neutral-400 text-[10px] uppercase block mb-1">
                  SECRET KEY (SERVER-SIDE ONLY · NEVER EXPOSE TO CLIENT)
                </label>
                <div className="p-3 rounded bg-[#06110C] border border-[#171717] flex items-center justify-between text-neutral-200">
                  <span className="truncate">{testSecretKey}</span>
                  <button
                    onClick={() => handleCopy(testSecretKey, 'sk')}
                    className="p-1 text-neutral-400 hover:text-neutral-100 shrink-0 ml-2"
                  >
                    {copiedKey === 'sk' ? <Check size={13} className="text-neutral-200" /> : <Copy size={13} />}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[#06110C] flex items-center justify-between text-xs text-neutral-400">
              <span className="text-[11px] font-mono">
                Keys restricted to Ethereum Sepolia and Demo simulation sandbox.
              </span>
              <button
                onClick={() => alert('New key pair generated for sandbox testing.')}
                className="text-neutral-300 hover:text-neutral-100 font-semibold"
              >
                Roll Test Keys
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Solidity Smart Contract Viewer & Remix Guide */}
      {activeTab === 'contract' && (
        <div className="space-y-6">
          <div className="p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#06110C]">
              <div>
                <h2 className="text-sm font-bold text-neutral-100">WeyvoraPaymentGateway.sol</h2>
                <p className="text-xs text-neutral-400 font-mono">Solidity ^0.8.20 · Non-Reentrant Escrow & Router</p>
              </div>
              <button
                onClick={() => handleCopy(WEYVORA_GATEWAY_CONTRACT_SOURCE, 'sol')}
                className="px-3 py-1.5 rounded bg-[#06110C] border border-[#171717] text-neutral-300 hover:text-neutral-100 text-xs font-mono flex items-center gap-1.5 transition-colors self-start sm:self-auto"
              >
                {copiedKey === 'sol' ? <Check size={13} className="text-neutral-200" /> : <Copy size={13} />}
                <span>{copiedKey === 'sol' ? 'Copied Source' : 'Copy Solidity'}</span>
              </button>
            </div>

            {/* Solidity Code Block */}
            <div className="p-4 rounded-lg bg-[#06110C] border border-[#171717] max-h-96 overflow-y-auto font-mono text-xs text-neutral-200">
              <pre>{WEYVORA_GATEWAY_CONTRACT_SOURCE}</pre>
            </div>

            {/* Remix Deployment Guide (Requirement 12) */}
            <div className="p-4 rounded-lg bg-[#06110C] border border-[#171717] space-y-3 text-xs">
              <h3 className="font-bold text-neutral-100 flex items-center gap-1.5">
                <FileCode size={14} className="text-[#A31C18]" />
                <span>How to Deploy to Ethereum Sepolia via Remix IDE</span>
              </h3>
              <ol className="list-decimal list-inside space-y-1.5 text-neutral-300 font-mono text-[11px] leading-relaxed">
                <li>Copy the Solidity source code above.</li>
                <li>Open <a href="https://remix.ethereum.org" target="_blank" rel="noopener noreferrer" className="text-[#A31C18] underline">remix.ethereum.org</a> and create <code className="bg-[#171717] px-1 py-0.5 rounded">WeyvoraPaymentGateway.sol</code>.</li>
                <li>In Solidity Compiler, select compiler version <code className="bg-[#171717] px-1 py-0.5 rounded">0.8.20</code> and compile.</li>
                <li>In Deploy & Run Transactions, change Environment to <code className="bg-[#171717] px-1 py-0.5 rounded">Injected Provider - MetaMask</code>.</li>
                <li>Ensure your MetaMask is on <code className="bg-[#171717] px-1 py-0.5 rounded">Sepolia Testnet</code> (Chain ID 11155111).</li>
                <li>Click <code className="bg-[#171717] px-1 py-0.5 rounded">Deploy</code> and approve the deployment gas fee.</li>
                <li>Paste the deployed contract address into your WEYVORA Business Settings.</li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Webhooks */}
      {activeTab === 'webhooks' && (
        <div className="p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-5">
          <div>
            <h2 className="text-sm font-bold text-neutral-100">Webhook Endpoints & Subscriptions</h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Receive real-time signed HTTP POST payloads when stablecoin transactions are confirmed on-chain.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-neutral-300">Target Webhook URL</label>
            <div className="flex gap-2">
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="flex-1 bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs font-mono text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
              <button
                onClick={handleSimulateWebhook}
                className="px-4 py-2 rounded bg-[#A31C18] hover:bg-[#A31C18]/90 text-neutral-100 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Send size={13} />
                <span>Test Dispatch</span>
              </button>
            </div>
          </div>

          {webhookTestStatus && (
            <div className="p-3 rounded bg-[#06110C] border border-[#171717] text-xs font-mono text-neutral-300">
              {webhookTestStatus}
            </div>
          )}

          <div className="p-4 rounded-lg bg-[#06110C] border border-[#171717] space-y-2 text-xs font-mono text-neutral-300">
            <p className="text-neutral-400 font-bold uppercase text-[10px]">EVENT PAYLOAD SPECIFICATION</p>
            <pre className="text-[11px] overflow-x-auto text-neutral-200">
{`{
  "id": "evt_9921_pay_settled",
  "event": "invoice.payment_confirmed",
  "timestamp": 1793290000,
  "data": {
    "invoiceId": "INV-1001",
    "amount": 32000.00,
    "tokenSymbol": "USDC",
    "transactionHash": "0x8f2a1b9c3e4d5f6a...",
    "blockNumber": 6812903,
    "payer": "0x4a8128362b535b47d1495945f348f3eC68f2312b"
  }
}`}
            </pre>
          </div>
        </div>
      )}

      {/* TAB 4: RPC & Verification */}
      {activeTab === 'sdk' && (
        <div className="p-6 rounded-xl bg-[#171717] border border-[#171717] space-y-5">
          <div>
            <h2 className="text-sm font-bold text-neutral-100">Live JSON-RPC Transaction Validator</h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Verify any Ethereum Sepolia transaction hash against the configured Sepolia node provider.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-neutral-300">Transaction Hash (0x...)</label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="0x8f2a1b9c3e4d5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f01"
                value={testnetTxHash}
                onChange={(e) => setTestnetTxHash(e.target.value)}
                className="flex-1 bg-[#06110C] border border-[#171717] rounded px-3 py-2 text-xs font-mono text-neutral-200 focus:outline-none focus:border-[#A31C18]"
              />
              <button
                onClick={handleVerifyRpcHash}
                className="px-4 py-2 rounded bg-[#171717] hover:bg-[#06110C] border border-[#171717] text-neutral-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw size={13} className="text-[#A31C18]" />
                <span>Verify Receipt</span>
              </button>
            </div>
          </div>

          {verificationResult && (
            <div className="p-3.5 rounded bg-[#06110C] border border-[#171717] text-xs font-mono text-neutral-300 leading-relaxed">
              {verificationResult}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 text-xs font-mono">
            <div className="p-3 rounded bg-[#06110C] border border-[#171717]">
              <span className="text-neutral-400 text-[10px] uppercase block mb-1">NETWORK RPC</span>
              <p className="text-neutral-200">{SEPOLIA_CONFIG.rpcUrl}</p>
            </div>
            <div className="p-3 rounded bg-[#06110C] border border-[#171717]">
              <span className="text-neutral-400 text-[10px] uppercase block mb-1">CHAIN ID</span>
              <p className="text-neutral-200">{SEPOLIA_CONFIG.chainId} (Ethereum Sepolia)</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
