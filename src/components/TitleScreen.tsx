import { ProtagonistId, PROTAGONISTS } from '../game/types';

interface TitleScreenProps {
  selectedProtagonist: ProtagonistId;
  hasSave: boolean;
  onSelectProtagonist: (id: ProtagonistId) => void;
  onStart: () => void;
  onContinue: () => void;
}

export function TitleScreen({
  selectedProtagonist,
  hasSave,
  onSelectProtagonist,
  onStart,
  onContinue,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-6 md:p-10 pointer-events-none safe-area-hud">
      {/* Top gradient scrim only for crisp emblem contrast over open sky */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,17,24,0.52) 0%, rgba(11,17,24,0.08) 42%, rgba(11,17,24,0.72) 100%)',
        }}
      />

      {/* Bespoke Emblem Lockup */}
      <div className="relative z-10 flex flex-col items-start max-w-xl">
        <svg
          viewBox="0 0 460 118"
          className="w-[300px] sm:w-[400px] md:w-[440px] h-auto"
          aria-label="Solaris Coast"
        >
          <defs>
            <linearGradient id="sunEmblem" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="52%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#db2777" />
            </linearGradient>
          </defs>
          <circle cx="44" cy="58" r="34" fill="url(#sunEmblem)" opacity="0.96" />
          <rect x="10" y="60" width="68" height="4" fill="#0b1117" opacity="0.7" />
          <rect x="14" y="69" width="60" height="4" fill="#0b1117" opacity="0.75" />
          <rect x="20" y="78" width="48" height="4" fill="#0b1117" opacity="0.8" />
          <text
            x="92"
            y="64"
            fontFamily="Barlow Condensed, Impact, sans-serif"
            fontWeight="800"
            fontSize="62"
            letterSpacing="3"
            fill="#f6f3ee"
          >
            SOLARIS
          </text>
          <text
            x="95"
            y="94"
            fontFamily="Barlow Condensed, Impact, sans-serif"
            fontWeight="700"
            fontSize="28"
            letterSpacing="11"
            fill="#fde68a"
          >
            COAST
          </text>
        </svg>
        <p className="mt-1 pl-1 text-sm text-[#e6edf5]/90 tracking-wide">
          Open-world crime action · Optimized for mobile &amp; desktop
        </p>
      </div>

      {/* Bottom Action & Character Switcher */}
      <div className="relative z-10 flex flex-col gap-5 items-start max-w-2xl pointer-events-auto">
        <div className="flex items-center gap-2">
          {(['lucas', 'maya'] as ProtagonistId[]).map((id) => {
            const p = PROTAGONISTS[id];
            const active = selectedProtagonist === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectProtagonist(id)}
                className={`px-4 py-2 rounded-lg text-left transition-colors border ${
                  active
                    ? 'bg-[#131b26]/95 border-[#f59e0b] text-[#f6f3ee]'
                    : 'bg-[#0b1118]/75 border-white/15 text-[#b0bcc9] hover:text-white'
                }`}
              >
                <div className="text-sm font-semibold leading-tight">{p.name}</div>
                <div className="text-[11px] text-[#9fb0c2]">{p.role}</div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={onStart}
            className="px-9 py-3.5 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0b1117] font-display text-2xl font-bold tracking-wider uppercase transition-transform active:scale-95 shadow-lg"
          >
            Play
          </button>
          {hasSave && (
            <button
              type="button"
              onClick={onContinue}
              className="px-6 py-3.5 rounded-lg hud-panel text-[#f6f3ee] hover:border-[#f59e0b]/60 font-display text-xl font-semibold tracking-wider uppercase transition-colors"
            >
              Continue Save
            </button>
          )}
        </div>

        <div className="text-xs text-[#d1dbe6]/85 tracking-wide">
          WASD Move · Space Jump/Brake · E Enter Vehicle · Tab Switch · G Radio · Esc Menu
        </div>
      </div>
    </div>
  );
}
