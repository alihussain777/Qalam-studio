import React, { useState } from 'react';
import { CornerDownLeft, Delete, Sparkles, X } from 'lucide-react';
import { URDU_DECORATIONS, URDU_KEYBOARD_ROWS, convertRomanToUrdu } from '../utils/urduTools';

interface UrduKeyboardProps {
  onInsert: (text: string) => void;
  onBackspace: () => void;
  onClose: () => void;
  fontFamily: string;
}

export const UrduKeyboard: React.FC<UrduKeyboardProps> = ({
  onInsert,
  onBackspace,
  onClose,
  fontFamily,
}) => {
  const [shift, setShift] = useState(false);
  const [romanInput, setRomanInput] = useState('');

  const handleRomanInsert = () => {
    if (!romanInput.trim()) return;
    onInsert(convertRomanToUrdu(romanInput.trim()) + ' ');
    setRomanInput('');
  };

  return (
    <div
      className="rounded-2xl p-2.5 shadow-xl"
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--accent-strong)' }}>
          <Sparkles className="h-3.5 w-3.5" />
          <span>اردو فونیٹک کی بورڈ</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full p-1 transition hover:opacity-75"
          style={{ color: 'var(--text-secondary)' }}
          title="Close Keyboard"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Quick Roman-to-Urdu mini bar */}
      <div className="mb-2 flex gap-1.5">
        <input
          type="text"
          value={romanInput}
          onChange={(e) => setRomanInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleRomanInsert();
            }
          }}
          placeholder="Type Roman Urdu (e.g. mohabbat, khush aamdeed)..."
          className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        />
        <button
          type="button"
          onClick={handleRomanInsert}
          className="rounded-lg px-2.5 py-1.5 text-xs font-semibold transition hover:brightness-110"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          → اردو
        </button>
      </div>

      {/* Decorative & Islamic symbols strip */}
      <div className="mb-2 flex flex-wrap gap-1">
        {URDU_DECORATIONS.map((sym) => (
          <button
            key={sym}
            type="button"
            onClick={() => onInsert(sym)}
            className="rounded-md border px-1.5 py-0.5 text-sm transition hover:border-amber-400/60 hover:bg-amber-500/15"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
              fontFamily: `"${fontFamily}", "Amiri", serif`,
            }}
          >
            {sym}
          </button>
        ))}
      </div>

      {/* Key rows */}
      <div className="space-y-1">
        {URDU_KEYBOARD_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="grid grid-cols-10 gap-1">
            {row.map((keyDef) => {
              const char = shift ? keyDef.shift : keyDef.base;
              return (
                <button
                  key={`${rIdx}-${keyDef.latin}`}
                  type="button"
                  onClick={() => onInsert(char)}
                  className="group relative flex h-9 flex-col items-center justify-center rounded-md border transition active:scale-95 hover:border-amber-400/70 hover:bg-amber-500/15"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span
                    className="text-base leading-none"
                    style={{ fontFamily: `"${fontFamily}", "Mehr Nastaliq Web", serif` }}
                  >
                    {char}
                  </span>
                  <span className="absolute top-0.5 left-1 text-[8px] opacity-40">
                    {keyDef.latin}
                  </span>
                </button>
              );
            })}
          </div>
        ))}

        {/* Bottom action row */}
        <div className="grid grid-cols-12 gap-1 pt-0.5">
          <button
            type="button"
            onClick={() => setShift((s) => !s)}
            className="col-span-3 rounded-md border py-1.5 text-xs font-semibold transition"
            style={{
              backgroundColor: shift ? 'var(--accent)' : 'var(--bg-input)',
              color: shift ? 'var(--accent-ink)' : 'var(--text-primary)',
              borderColor: shift ? 'var(--accent)' : 'var(--border-subtle)',
            }}
          >
            Shift ⇧
          </button>
          <button
            type="button"
            onClick={() => onInsert(' ')}
            className="col-span-5 rounded-md border py-1.5 text-xs font-medium transition hover:bg-white/10"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            اسپیس (Space)
          </button>
          <button
            type="button"
            onClick={() => onInsert('\n')}
            className="col-span-2 flex items-center justify-center rounded-md border py-1.5 transition hover:bg-white/10"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            title="New Line"
          >
            <CornerDownLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onBackspace}
            className="col-span-2 flex items-center justify-center rounded-md border py-1.5 text-rose-400 transition hover:bg-rose-500/15"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-subtle)',
            }}
            title="Backspace"
          >
            <Delete className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
