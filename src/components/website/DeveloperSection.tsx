/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Copy, Check, Terminal, ExternalLink, Code2, ShieldAlert } from 'lucide-react';
import { DEFAULT_SEPOLIA_PAYMENT_GATEWAY_ADDRESS } from '../../contracts/WeyvoraPaymentGateway.ts';

export const DeveloperSection: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'js' | 'react' | 'curl'>('js');
  const [copied, setCopied] = useState(false);

  const snippets = {
    js: `// Illustrative Client-Side Integration Example
import { Weyvora } from '@weyvora/sdk';

const weyvora = new Weyvora({
  publishableKey: 'pk_test_weyvora_8921a4f02',
  network: 'sepolia' // or 'ethereum-mainnet'
});

// Launch modal checkout for invoice
async function handlePay() {
  const session = await weyvora.checkout({
    invoiceId: 'INV-1001',
    theme: 'luxury-charcoal',
    onSuccess: (receipt) => {
      console.log('Payment verified on-chain:', receipt.transactionHash);
      updateOrderUI(receipt);
    },
    onError: (error) => {
      console.error('Settlement failed:', error.message);
    }
  });
}`,
    react: `// React Component Integration Example
import React, { useState } from 'react';
import { useWeyvoraCheckout } from '@weyvora/react';

export function CheckoutButton({ invoiceId, amount }) {
  const { openCheckout, isVerifying } = useWeyvoraCheckout();

  return (
    <button
      onClick={() => openCheckout({
        invoiceId,
        preferredToken: 'USDC',
        onSuccess: (receipt) => alert('Settled: ' + receipt.transactionHash)
      })}
      disabled={isVerifying}
      className="btn-weyvora"
    >
      {isVerifying ? 'Verifying on Sepolia...' : \`Pay \${amount} USDC\`}
    </button>
  );
}`,
    curl: `# Create an invoice via WEYVORA REST API
curl -X POST https://api.weyvora.network/v1/invoices \\
  -H "Authorization: Bearer sk_test_weyvora_99210" \\
  -H "Content-Type: application/json" \\
  -d '{
    "customer": { "name": "Acme Labs", "email": "finance@acme.io" },
    "amount": 2500.00,
    "token": "USDC",
    "network": "sepolia",
    "description": "High-Throughput RPC Tier 1 Retainer",
    "dueDate": "2026-11-15"
  }'`,
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(snippets[activeTab]);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section id="developers" className="py-24 border-t border-[#171717] bg-[#06110C] relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-left">
        {/* Header */}
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#171717] border border-[#171717] text-neutral-300 text-xs font-mono mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-[#A31C18]" />
            <span>DEVELOPER SDK & APIS</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-neutral-100 tracking-tight text-balance">
            Embed stablecoin checkout into any application.
          </h2>
          <p className="mt-4 text-base text-neutral-300 leading-relaxed text-balance">
            WEYVORA is architected so external platforms, e-commerce stores, and digital agencies can collect cryptocurrency payments without deploying custom smart contracts or handling complex node RPC infrastructure.
          </p>
        </div>

        {/* Code Showcase Terminal */}
        <div className="bg-[#171717] border border-[#171717] rounded-xl overflow-hidden shadow-2xl">
          {/* Top Bar of Code Viewer */}
          <div className="flex flex-wrap items-center justify-between px-6 py-4 border-b border-[#06110C] bg-[#171717]">
            <div className="flex items-center gap-3">
              <Terminal size={16} className="text-[#A31C18]" />
              <div className="flex gap-1.5 bg-[#06110C] p-1 rounded border border-[#171717]">
                <button
                  onClick={() => setActiveTab('js')}
                  className={`px-3 py-1 text-xs font-mono font-medium rounded transition-colors ${
                    activeTab === 'js' ? 'bg-[#171717] text-neutral-100 border border-[#171717]' : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  JavaScript SDK
                </button>
                <button
                  onClick={() => setActiveTab('react')}
                  className={`px-3 py-1 text-xs font-mono font-medium rounded transition-colors ${
                    activeTab === 'react' ? 'bg-[#171717] text-neutral-100 border border-[#171717]' : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  React Hook
                </button>
                <button
                  onClick={() => setActiveTab('curl')}
                  className={`px-3 py-1 text-xs font-mono font-medium rounded transition-colors ${
                    activeTab === 'curl' ? 'bg-[#171717] text-neutral-100 border border-[#171717]' : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  cURL REST API
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 mt-2 sm:mt-0">
              <span className="text-[11px] font-mono text-neutral-400">
                Illustrative SDK Architecture
              </span>
              <button
                onClick={handleCopy}
                className="px-3 py-1.5 rounded bg-[#06110C] border border-[#171717] text-neutral-300 hover:text-neutral-100 text-xs font-mono flex items-center gap-1.5 transition-colors"
                aria-label="Copy Code Snippet"
              >
                {copied ? <Check size={13} className="text-neutral-200" /> : <Copy size={13} />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Snippet body */}
          <div className="p-6 overflow-x-auto bg-[#06110C]/90 font-mono text-xs sm:text-sm text-neutral-200 leading-relaxed">
            <pre className="text-left">{snippets[activeTab]}</pre>
          </div>

          {/* Footer of developer section: Smart Contract & Testnet Details */}
          <div className="p-6 bg-[#171717] border-t border-[#06110C] grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-neutral-300">
            <div>
              <p className="font-semibold text-neutral-100 uppercase tracking-wider font-mono text-[11px] mb-1">
                SEPOLIA CONTRACT GATEWAY
              </p>
              <p className="font-mono text-neutral-400 truncate">
                {DEFAULT_SEPOLIA_PAYMENT_GATEWAY_ADDRESS}
              </p>
              <span className="text-[10px] text-neutral-500 mt-1 block">Solidity 0.8.20 · ReentrancyGuard</span>
            </div>
            <div>
              <p className="font-semibold text-neutral-100 uppercase tracking-wider font-mono text-[11px] mb-1">
                WEBHOOK SIGNATURES
              </p>
              <p className="text-neutral-400">
                HMAC-SHA256 headers provided on every payment confirmation event with retry exponential backoff.
              </p>
            </div>
            <div>
              <p className="font-semibold text-neutral-100 uppercase tracking-wider font-mono text-[11px] mb-1">
                FAUCET & TESTNET READY
              </p>
              <p className="text-neutral-400">
                Easily simulate transactions with the built-in demo simulator or test real transfers on Ethereum Sepolia.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
