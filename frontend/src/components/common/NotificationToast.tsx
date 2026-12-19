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
    <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((toast) => {
        const toneClass =
          toast.type === 'success'
            ? 'glass-tint-teal'
            : toast.type === 'error'
            ? 'glass-tint-crimson'
            : 'glass-tint-cocoa';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl shadow-2xl text-[#F3F8FA] transition-all duration-300 ${toneClass}`}
          >
            <div className="mt-0.5 shrink-0">
              {toast.type === 'success' ? (
                <CheckCircle2 size={18} className="text-[#1686A8]" />
              ) : toast.type === 'error' ? (
                <AlertCircle size={18} className="text-[#D71927]" />
              ) : (
                <Info size={18} className="text-[#8B5A3C]" />
              )}
            </div>
            <div className="flex-1">
              <h4 className="text-xs font-semibold text-[#F3F8FA] leading-tight">
                {toast.title}
              </h4>
              {toast.message && (
                <p className="text-xs text-[#E8F1F5]/80 mt-1 leading-relaxed">
                  {toast.message}
                </p>
              )}
            </div>
            <button
              onClick={() => onDismiss(toast.id)}
              className="text-[#CDE0E8]/70 hover:text-[#F3F8FA] p-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
