import React, { useState } from 'react';
import { ExternalLink, KeyRound, Settings, Sparkles, X } from 'lucide-react';
import type { AIProvider } from '../types/studio';

interface ApiKeyGuideModalProps {
  defaultProvider: AIProvider;
  onOpenAiSettings: (provider: AIProvider) => void;
  onClose: () => void;
}

export const ApiKeyGuideModal: React.FC<ApiKeyGuideModalProps> = ({
  defaultProvider,
  onOpenAiSettings,
  onClose,
}) => {
  const [provider, setProvider] = useState<AIProvider>(defaultProvider);

  const isGemini = provider === 'gemini';
  const portalUrl = isGemini
    ? 'https://aistudio.google.com/apikey'
    : 'https://console.groq.com/keys';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-t-3xl shadow-2xl pb-safe sm:rounded-3xl"
        style={{
          backgroundColor: 'var(--bg-panel)',
          border: '1px solid var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
        </div>

        {/* Header */}
        <div
          className="flex items-center justify-between px-5 pt-3 pb-3"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-strong)' }}
            >
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold">Free AI Urdu Captions Setup</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                1-minute free API key · Auto-detects latest working model
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {/* Choose Free Provider */}
          <div
            className="grid grid-cols-2 gap-1.5 rounded-2xl p-1"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <button
              type="button"
              onClick={() => setProvider('gemini')}
              className="h-9 rounded-xl font-semibold transition"
              style={{
                backgroundColor: isGemini ? 'var(--accent)' : 'transparent',
                color: isGemini ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              Google Gemini (Free)
            </button>
            <button
              type="button"
              onClick={() => setProvider('groq')}
              className="h-9 rounded-xl font-semibold transition"
              style={{
                backgroundColor: !isGemini ? 'var(--accent)' : 'transparent',
                color: !isGemini ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              Groq Whisper (Free)
            </button>
          </div>

          {/* Easy Roman Urdu + English Steps */}
          <div className="space-y-2.5">
            <StepCard
              num="1"
              title={isGemini ? 'Google AI Studio kholein (100% Free)' : 'Groq Console kholein (100% Free)'}
              desc={
                isGemini
                  ? 'Neeche button dabaye aur apni Google / Gmail ID se sign in karein — koi credit card nahi chahiye.'
                  : 'Neeche button dabaye aur Gmail se free Groq account sign in karein — Urdu Whisper audio bohot tez hai.'
              }
            />
            <StepCard
              num="2"
              title={isGemini ? '"Create API Key" click kar ke key copy karein' : '"Create API Key" par click kar ke key copy karein'}
              desc={
                isGemini
                  ? 'Aapko "AIza..." se shuru hone wali free API key mil jayegi — usay copy kar lein.'
                  : 'Aapko "gsk_..." se shuru hone wali free API key mil jayegi — usay copy kar lein.'
              }
            />
            <StepCard
              num="3"
              title="App Settings → AI & API mein paste karein"
              desc="Qalam Studio khud aapki key ko analyze kar ke latest working free model automatically load kar legi aur model ka naam show kar degi!"
            />
          </div>

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <a
              href={portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-xs font-semibold transition active:scale-[0.98]"
              style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
            >
              <ExternalLink className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span>
                {isGemini ? 'Get Free Gemini API Key (AI Studio)' : 'Get Free Groq Whisper Key'}
              </span>
            </a>

            <button
              type="button"
              onClick={() => onOpenAiSettings(provider)}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-xs font-bold transition active:scale-[0.98]"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Settings className="h-4 w-4" />
              <span>Open Settings &amp; Paste Key</span>
            </button>
          </div>

          <div
            className="flex items-center justify-center gap-1.5 text-[10px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <KeyRound className="h-3 w-3" />
            <span>Your API key stays 100% private on your own device only.</span>
          </div>
        </div>
      </div>
    </div>
  );
};

function StepCard({ num, title, desc }: { num: string; title: string; desc: string }) {
  return (
    <div
      className="flex items-start gap-3 rounded-2xl p-3"
      style={{ backgroundColor: 'var(--bg-surface)' }}
    >
      <span
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
      >
        {num}
      </span>
      <div className="min-w-0">
        <div className="font-semibold leading-snug">{title}</div>
        <p className="mt-0.5 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {desc}
        </p>
      </div>
    </div>
  );
}
