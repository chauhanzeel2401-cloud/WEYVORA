/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'lg',
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidthClass = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '4xl': 'max-w-4xl',
  }[maxWidth];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Frosted glass backdrop */}
      <div
        className="fixed inset-0 bg-[#050E13]/72 backdrop-blur-md transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Elevated Glass Modal Surface */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-headline"
        className={`relative w-full ${maxWidthClass} max-h-[90vh] flex flex-col rounded-2xl glass-modal z-10 overflow-hidden`}
      >
        {/* Subtle top edge specular refraction line */}
        <div
          className="h-[2px] w-full shrink-0"
          style={{
            background: 'linear-gradient(90deg, rgba(22,134,168,0.85) 0%, rgba(139,90,60,0.65) 55%, rgba(215,25,39,0.7) 100%)',
          }}
        />

        {/* Header */}
        <div className="flex items-start justify-between p-6 border-b border-white/10 bg-white/[0.03]">
          <div>
            <h3 id="modal-headline" className="text-lg font-semibold text-[#F3F8FA] tracking-tight">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-[#CDE0E8]/75 mt-1">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#CDE0E8]/75 hover:text-[#F3F8FA] hover:bg-white/10 border border-transparent hover:border-white/15 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 text-sm text-[#E8F1F5]">
          {children}
        </div>
      </div>
    </div>
  );
};
