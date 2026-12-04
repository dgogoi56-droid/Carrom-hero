import React from 'react';

interface CarromBoardViewProps {
  whiteRemaining: number;
  blackRemaining: number;
  queenPocketed: boolean;
  queenCovered: boolean;
  currentTurn: 'playerA' | 'playerB';
  playerAName: string;
  playerBName: string;
  duesA?: number;
  duesB?: number;
}

export const CarromBoardView: React.FC<CarromBoardViewProps> = ({
  whiteRemaining,
  blackRemaining,
  queenPocketed,
  queenCovered,
  currentTurn,
  playerAName,
  playerBName,
  duesA = 0,
  duesB = 0
}) => {
  return (
    <div className="relative w-full max-w-[360px] mx-auto aspect-square bg-[#cbb28d] rounded-2xl p-3 shadow-2xl border-8 border-[#3b2313] flex flex-col items-center justify-center select-none overflow-hidden">
      {/* Wooden Frame Sheen Effect */}
      <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-black/25 pointer-events-none rounded-lg" />

      {/* SVG Board Rendering matching standard ICF specifications */}
      <svg
        viewBox="0 0 400 400"
        className="w-full h-full drop-shadow-md"
        style={{ shapeRendering: 'geometricPrecision' }}
      >
        <defs>
          {/* Radial gradient for corner pockets */}
          <radialGradient id="pocketGrad" cx="50%" cy="50%" r="50%">
            <stop offset="60%" stopColor="#111111" />
            <stop offset="100%" stopColor="#2c2c2c" />
          </radialGradient>
          {/* Center Circle Star Pattern */}
          <linearGradient id="centerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
        </defs>

        {/* Outer Playing Surface border */}
        <rect x="10" y="10" width="380" height="380" rx="6" fill="#e7d4b5" stroke="#4a2e1b" strokeWidth="2" />

        {/* 4 Corner Pockets */}
        <circle cx="28" cy="28" r="22" fill="url(#pocketGrad)" stroke="#222" strokeWidth="2" />
        <circle cx="372" cy="28" r="22" fill="url(#pocketGrad)" stroke="#222" strokeWidth="2" />
        <circle cx="28" cy="372" r="22" fill="url(#pocketGrad)" stroke="#222" strokeWidth="2" />
        <circle cx="372" cy="372" r="22" fill="url(#pocketGrad)" stroke="#222" strokeWidth="2" />

        {/* Center Pattern (Center Circle: 3.18cm radius scale) */}
        <circle cx="200" cy="200" r="50" fill="none" stroke="#dc2626" strokeWidth="1.5" strokeDasharray="3 3" />
        <circle cx="200" cy="200" r="32" fill="none" stroke="#b91c1c" strokeWidth="2" />
        <circle cx="200" cy="200" r="16" fill="url(#centerGrad)" stroke="#991b1b" strokeWidth="1.5" />

        {/* Baselines & Circles for all 4 quadrants */}
        {/* Bottom (Player A) */}
        <g stroke={currentTurn === 'playerA' ? '#dc2626' : '#6b4c35'} strokeWidth="1.5">
          <line x1="80" y1="330" x2="320" y2="330" />
          <line x1="80" y1="344" x2="320" y2="344" />
          <circle cx="80" cy="337" r="9" fill={currentTurn === 'playerA' ? '#ef4444' : '#c2410c'} stroke="#000" strokeWidth="1" />
          <circle cx="320" cy="337" r="9" fill={currentTurn === 'playerA' ? '#ef4444' : '#c2410c'} stroke="#000" strokeWidth="1" />
        </g>

        {/* Top (Player B) */}
        <g stroke={currentTurn === 'playerB' ? '#dc2626' : '#6b4c35'} strokeWidth="1.5">
          <line x1="80" y1="70" x2="320" y2="70" />
          <line x1="80" y1="56" x2="320" y2="56" />
          <circle cx="80" cy="63" r="9" fill={currentTurn === 'playerB' ? '#ef4444' : '#c2410c'} stroke="#000" strokeWidth="1" />
          <circle cx="320" cy="63" r="9" fill={currentTurn === 'playerB' ? '#ef4444' : '#c2410c'} stroke="#000" strokeWidth="1" />
        </g>

        {/* Left Baseline */}
        <g stroke="#6b4c35" strokeWidth="1.5">
          <line x1="70" y1="80" x2="70" y2="320" />
          <line x1="56" y1="80" x2="56" y2="320" />
          <circle cx="63" cy="80" r="9" fill="#c2410c" stroke="#000" strokeWidth="1" />
          <circle cx="63" cy="320" r="9" fill="#c2410c" stroke="#000" strokeWidth="1" />
        </g>

        {/* Right Baseline */}
        <g stroke="#6b4c35" strokeWidth="1.5">
          <line x1="330" y1="80" x2="330" y2="320" />
          <line x1="344" y1="80" x2="344" y2="320" />
          <circle cx="337" cy="80" r="9" fill="#c2410c" stroke="#000" strokeWidth="1" />
          <circle cx="337" cy="320" r="9" fill="#c2410c" stroke="#000" strokeWidth="1" />
        </g>

        {/* 4 Diagonal Arrows pointing to pockets */}
        <g stroke="#991b1b" strokeWidth="1.5" opacity="0.75">
          <line x1="140" y1="140" x2="45" y2="45" />
          <circle cx="140" cy="140" r="4" fill="#991b1b" />
          <line x1="260" y1="140" x2="355" y2="45" />
          <circle cx="260" cy="140" r="4" fill="#991b1b" />
          <line x1="140" y1="260" x2="45" y2="355" />
          <circle cx="140" cy="260" r="4" fill="#991b1b" />
          <line x1="260" y1="260" x2="355" y2="355" />
          <circle cx="260" cy="260" r="4" fill="#991b1b" />
        </g>

        {/* Active Turn Striker Indicator on baseline */}
        {currentTurn === 'playerA' ? (
          <circle cx="200" cy="337" r="14" fill="#f8fafc" stroke="#dc2626" strokeWidth="3" className="animate-pulse" />
        ) : (
          <circle cx="200" cy="63" r="14" fill="#f8fafc" stroke="#dc2626" strokeWidth="3" className="animate-pulse" />
        )}
      </svg>

      {/* Floating Interactive Piece Status Overlay */}
      <div className="absolute inset-x-3 bottom-3 bg-slate-900/90 backdrop-blur-md rounded-xl p-2.5 text-white flex items-center justify-between text-xs shadow-lg border border-slate-700/60">
        {/* Player A (White) */}
        <div className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition-all ${currentTurn === 'playerA' ? 'bg-red-600/30 border border-red-500/50' : ''}`}>
          <div className="w-4 h-4 rounded-full bg-white border-2 border-slate-300 shadow-sm flex items-center justify-center font-bold text-[10px] text-slate-900">
            {whiteRemaining}
          </div>
          <div>
            <div className="font-semibold truncate max-w-[70px]">{playerAName.split(' ')[0]}</div>
            <div className="text-[10px] text-slate-300">White {duesA > 0 && <span className="text-amber-400 font-bold">• Due: {duesA}</span>}</div>
          </div>
        </div>

        {/* Queen Status Center Badge */}
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-1">
            <div
              className={`w-5 h-5 rounded-full flex items-center justify-center shadow-md transition-all ${
                queenCovered
                  ? 'bg-emerald-600 ring-2 ring-emerald-400 text-white'
                  : queenPocketed
                  ? 'bg-amber-500 ring-2 ring-amber-300 animate-bounce text-slate-900'
                  : 'bg-red-600 ring-2 ring-red-400 text-white'
              }`}
            >
              <span className="font-black text-[10px]">Q</span>
            </div>
          </div>
          <span className="text-[9px] font-medium text-slate-300 mt-0.5">
            {queenCovered ? 'Covered (3pts)' : queenPocketed ? 'Needs Cover!' : 'On Board'}
          </span>
        </div>

        {/* Player B (Black) */}
        <div className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition-all ${currentTurn === 'playerB' ? 'bg-red-600/30 border border-red-500/50' : ''}`}>
          <div className="text-right">
            <div className="font-semibold truncate max-w-[70px]">{playerBName.split(' ')[0]}</div>
            <div className="text-[10px] text-slate-300">Black {duesB > 0 && <span className="text-amber-400 font-bold">• Due: {duesB}</span>}</div>
          </div>
          <div className="w-4 h-4 rounded-full bg-black border-2 border-slate-600 shadow-sm flex items-center justify-center font-bold text-[10px] text-white">
            {blackRemaining}
          </div>
        </div>
      </div>
    </div>
  );
};
