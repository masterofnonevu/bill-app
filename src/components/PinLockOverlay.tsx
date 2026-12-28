import { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { hashPin } from '../lib/calculations';

interface PinLockOverlayProps {
  expectedPinHash: string;
  onUnlock: () => void;
  onLogout: () => void;
}

export function PinLockOverlay({ expectedPinHash, onUnlock, onLogout }: PinLockOverlayProps) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handlePress = async (d: string) => {
    if (checking || digits.length >= 4) return;
    setError('');
    const next = digits + d;
    setDigits(next);
    if (next.length === 4) {
      setChecking(true);
      const hashed = await hashPin(next);
      setChecking(false);
      if (hashed === expectedPinHash) {
        onUnlock();
      } else {
        setError('Incorrect PIN. Please try again.');
        setDigits('');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#F7F8FA] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-xs bg-white border border-[#E5E7EB] rounded-2xl p-6 text-center">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-display text-xl font-bold text-[#111827]">Legder is Locked</h1>
        <p className="mt-1 text-xs text-[#6B7280]">Enter your 4-digit PIN to access your ledger</p>

        <div className="mt-6 flex items-center justify-center gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`h-3.5 w-3.5 rounded-full border transition-colors ${
                i < digits.length
                  ? 'bg-[#EA580C] border-[#EA580C]'
                  : 'bg-white border-[#CBD5E1]'
              }`}
            />
          ))}
        </div>

        {error && <p className="mt-3 text-xs font-medium text-[#B91C1C]">{error}</p>}

        <div className="mt-6 grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => handlePress(n)}
              className="min-h-[52px] rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-lg font-semibold text-[#111827] tabular-nums active:scale-95 transition-transform"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[52px] rounded-xl text-xs font-medium text-[#6B7280] hover:bg-[#F3F4F6]"
          >
            Sign Out
          </button>
          <button
            type="button"
            onClick={() => handlePress('0')}
            className="min-h-[52px] rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-lg font-semibold text-[#111827] tabular-nums active:scale-95 transition-transform"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => {
              setDigits((prev) => prev.slice(0, -1));
              setError('');
            }}
            aria-label="Backspace"
            className="min-h-[52px] rounded-xl flex items-center justify-center text-[#374151] hover:bg-[#F3F4F6]"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
