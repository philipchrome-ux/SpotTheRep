import React from 'react';

interface LegalModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-md w-full p-5 space-y-4 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h3 className="text-base font-bold text-white">Terms of Service & AI Disclaimer</h3>
          <button onClick={onClose} className="text-zinc-400 hover:text-white text-sm font-bold">
            ✕
          </button>
        </div>

        <div className="space-y-3 text-xs text-zinc-300 leading-relaxed">
          <p>
            <strong>1. AI-Assisted Guidance Only:</strong> SpotTheRep uses artificial intelligence and
            pattern-matching heuristics to screen user-submitted photographs and serial/date codes.
            Results represent an automated visual opinion, not a physical authentication or financial
            guarantee.
          </p>
          <p>
            <strong>2. No Brand Affiliation:</strong> SpotTheRep is an independent UK verification tool
            and is not affiliated with, endorsed by, or sponsored by Nike, Jordan Brand, Louis Vuitton,
            Chanel, Rolex, eBay, Vinted, or Depop.
          </p>
          <p>
            <strong>3. Buyer & Seller Responsibility:</strong> Users remain solely responsible for
            conducting due diligence and using marketplace buyer-protection payment methods before
            completing any transaction.
          </p>
          <p>
            <strong>4. Certificate Integrity:</strong> SpotTheRep Certificate IDs (STR-XXXXX) reflect the
            exact images uploaded at the time of inspection. Buyers should verify that the item received
            matches the photographs displayed on the public certificate record.
          </p>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-xs transition"
        >
          I Understand
        </button>
      </div>
    </div>
  );
};
