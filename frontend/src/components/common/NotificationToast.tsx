/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message?: string;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-start gap-3 p-4 rounded-lg bg-[#171717] border border-[#A31C18]/30 shadow-xl text-neutral-100 transition-all duration-300"
          style={{
            boxShadow: '0 10px 25px -5px rgba(6, 17, 12, 0.95), 0 0 0 1px rgba(163, 28, 24, 0.25)',
          }}
        >
          <div className="mt-0.5 shrink-0 text-neutral-300">
            {toast.type === 'success' ? (
              <CheckCircle2 size={18} className="text-neutral-200" />
            ) : toast.type === 'error' ? (
              <AlertCircle size={18} className="text-[#A31C18]" />
            ) : (
              <Info size={18} className="text-neutral-300" />
            )}
          </div>
          <div className="flex-1">
            <h4 className="text-xs font-semibold text-neutral-100 leading-tight">
              {toast.title}
            </h4>
            {toast.message && (
              <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                {toast.message}
              </p>
            )}
          </div>
          <button
            onClick={() => onDismiss(toast.id)}
            className="text-neutral-400 hover:text-neutral-100 p-0.5 rounded transition-colors"
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};
