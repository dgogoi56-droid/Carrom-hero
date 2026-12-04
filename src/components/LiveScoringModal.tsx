import React, { useEffect, useState } from 'react';
import {
  X,
  RotateCcw,
  CheckCircle2,
  Flame,
  Award,
  History,
  Pencil,
  Minus,
  Plus
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { CarromMatch, ScoringAction } from '../types';
import { CarromBoardView } from './CarromBoardView';
import { CarromDbService } from '../firebase/db';

interface LiveScoringModalProps {
  match: CarromMatch;
  isOpen: boolean;
  onClose: () => void;
  isRefereeOrOrganiser: boolean;
  currentUserId?: string;
}

interface ScoreSnapshot {
  whiteRemaining: number;
  blackRemaining: number;
  queenPocketed: boolean;
  queenCovered: boolean;
  queenClaimedBy: 'playerA' | 'playerB' | null;
  currentTurn: 'playerA' | 'playerB';
  duesA: number;
  duesB: number;
  scoreA: number;
  scoreB: number;
  boardsWonA: number;
  boardsWonB: number;
  currentBoardNum: number;
  actionHistory: ScoringAction[];
}

export const LiveScoringModal: React.FC<LiveScoringModalProps> = ({
  match,
  isOpen,
  onClose,
  isRefereeOrOrganiser
}) => {
  // Board State
  const [whiteRemaining, setWhiteRemaining] = useState<number>(5);
  const [blackRemaining, setBlackRemaining] = useState<number>(6);
  const [queenPocketed, setQueenPocketed] = useState<boolean>(false);
  const [queenCovered, setQueenCovered] = useState<boolean>(false);
  const [queenClaimedBy, setQueenClaimedBy] = useState<'playerA' | 'playerB' | null>(null);
  const [currentTurn, setCurrentTurn] = useState<'playerA' | 'playerB'>(match.currentBreak || 'playerA');
  const [duesA, setDuesA] = useState<number>(0);
  const [duesB, setDuesB] = useState<number>(0);

  // Match score state
  const [scoreA, setScoreA] = useState<number>(match.scoreA);
  const [scoreB, setScoreB] = useState<number>(match.scoreB);
  const [boardsWonA, setBoardsWonA] = useState<number>(match.boardsWonA);
  const [boardsWonB, setBoardsWonB] = useState<number>(match.boardsWonB);
  const [currentBoardNum, setCurrentBoardNum] = useState<number>(match.currentBoard || 1);
  const [refereeNotes, setRefereeNotes] = useState<string>(match.refereeNotes || '');

  // Undo stack for wrong touches / accidental taps
  const [undoStack, setUndoStack] = useState<ScoreSnapshot[]>([]);

  // Direct Score & Piece Correction Editor state
  const [isEditingScore, setIsEditingScore] = useState<boolean>(false);
  const [editScoreA, setEditScoreA] = useState<number>(match.scoreA);
  const [editScoreB, setEditScoreB] = useState<number>(match.scoreB);
  const [editBoardsA, setEditBoardsA] = useState<number>(match.boardsWonA);
  const [editBoardsB, setEditBoardsB] = useState<number>(match.boardsWonB);
  const [editBoardNum, setEditBoardNum] = useState<number>(match.currentBoard || 1);
  const [editWhiteRem, setEditWhiteRem] = useState<number>(5);
  const [editBlackRem, setEditBlackRem] = useState<number>(6);
  const [editDuesA, setEditDuesA] = useState<number>(0);
  const [editDuesB, setEditDuesB] = useState<number>(0);
  const [editQueenState, setEditQueenState] = useState<
    'on_board' | 'pocketed_A' | 'pocketed_B' | 'covered_A' | 'covered_B'
  >('on_board');
  const [editReason, setEditReason] = useState<string>('');
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);
  const [correctionBanner, setCorrectionBanner] = useState<string | null>(null);

  // Board Completion confirmation modal
  const [boardEndModal, setBoardEndModal] = useState<{
    show: boolean;
    winner: 'playerA' | 'playerB';
    pointsAwarded: number;
    reason: string;
  } | null>(null);

  // Action log
  const [actionHistory, setActionHistory] = useState<ScoringAction[]>([
    {
      id: 'act-init',
      timestamp: new Date().toLocaleTimeString(),
      playerId: match.playerAId,
      playerName: match.playerAName,
      actionType: 'pocket_white',
      pointsDelta: 0,
      description: `Board ${match.currentBoard || 1} commenced. White broke.`
    }
  ]);

  // Sync state whenever a different match is opened
  useEffect(() => {
    setScoreA(match.scoreA);
    setScoreB(match.scoreB);
    setBoardsWonA(match.boardsWonA);
    setBoardsWonB(match.boardsWonB);
    setCurrentBoardNum(match.currentBoard || 1);
    setRefereeNotes(match.refereeNotes || '');
    setCurrentTurn(match.currentBreak || 'playerA');
    setWhiteRemaining(5);
    setBlackRemaining(6);
    setQueenPocketed(false);
    setQueenCovered(false);
    setQueenClaimedBy(null);
    setDuesA(0);
    setDuesB(0);
    setUndoStack([]);
    setIsEditingScore(false);
    setCorrectionBanner(null);
    setBoardEndModal(null);
    setActionHistory([
      {
        id: `act-init-${match.id}`,
        timestamp: new Date().toLocaleTimeString(),
        playerId: match.playerAId,
        playerName: match.playerAName,
        actionType: 'pocket_white',
        pointsDelta: 0,
        description: `Board ${match.currentBoard || 1} loaded. Current score ${match.scoreA} - ${match.scoreB}.`
      }
    ]);
  }, [match.id]);

  if (!isOpen) return null;

  const activePlayerName = currentTurn === 'playerA' ? match.playerAName : match.playerBName;
  const activePlayerColor = currentTurn === 'playerA' ? 'White' : 'Black';

  const captureSnapshot = (): ScoreSnapshot => ({
    whiteRemaining,
    blackRemaining,
    queenPocketed,
    queenCovered,
    queenClaimedBy,
    currentTurn,
    duesA,
    duesB,
    scoreA,
    scoreB,
    boardsWonA,
    boardsWonB,
    currentBoardNum,
    actionHistory
  });

  const pushUndoSnapshot = () => {
    const snap = captureSnapshot();
    setUndoStack((prev) => [...prev.slice(-29), snap]);
  };

  const handleUndoLastAction = async () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));

    const scoreChanged =
      prev.scoreA !== scoreA ||
      prev.scoreB !== scoreB ||
      prev.boardsWonA !== boardsWonA ||
      prev.boardsWonB !== boardsWonB ||
      prev.currentBoardNum !== currentBoardNum;

    setWhiteRemaining(prev.whiteRemaining);
    setBlackRemaining(prev.blackRemaining);
    setQueenPocketed(prev.queenPocketed);
    setQueenCovered(prev.queenCovered);
    setQueenClaimedBy(prev.queenClaimedBy);
    setCurrentTurn(prev.currentTurn);
    setDuesA(prev.duesA);
    setDuesB(prev.duesB);
    setScoreA(prev.scoreA);
    setScoreB(prev.scoreB);
    setBoardsWonA(prev.boardsWonA);
    setBoardsWonB(prev.boardsWonB);
    setCurrentBoardNum(prev.currentBoardNum);
    setBoardEndModal(null);

    const undoLog: ScoringAction = {
      id: `act-undo-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      playerId: match.playerAId,
      playerName: 'Umpire',
      actionType: 'foul_technical',
      pointsDelta: 0,
      description: 'Undid last scoring action (wrong touch reversed).'
    };
    setActionHistory([undoLog, ...prev.actionHistory]);
    setCorrectionBanner('Last action undone.');

    if (scoreChanged) {
      try {
        await CarromDbService.updateMatch(match.id, {
          scoreA: prev.scoreA,
          scoreB: prev.scoreB,
          boardsWonA: prev.boardsWonA,
          boardsWonB: prev.boardsWonB,
          currentBoard: prev.currentBoardNum
        });
      } catch (err) {
        console.warn('Undo sync notice:', err);
      }
    }
  };

  const openScoreEditor = () => {
    setEditScoreA(scoreA);
    setEditScoreB(scoreB);
    setEditBoardsA(boardsWonA);
    setEditBoardsB(boardsWonB);
    setEditBoardNum(currentBoardNum);
    setEditWhiteRem(whiteRemaining);
    setEditBlackRem(blackRemaining);
    setEditDuesA(duesA);
    setEditDuesB(duesB);
    if (queenCovered && queenClaimedBy === 'playerA') setEditQueenState('covered_A');
    else if (queenCovered && queenClaimedBy === 'playerB') setEditQueenState('covered_B');
    else if (queenPocketed && queenClaimedBy === 'playerA') setEditQueenState('pocketed_A');
    else if (queenPocketed && queenClaimedBy === 'playerB') setEditQueenState('pocketed_B');
    else setEditQueenState('on_board');
    setEditReason('');
    setCorrectionBanner(null);
    setIsEditingScore(true);
  };

  const handleApplyScoreCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    pushUndoSnapshot();
    setIsSavingEdit(true);

    const safeScoreA = Math.max(0, Math.min(99, Math.round(editScoreA) || 0));
    const safeScoreB = Math.max(0, Math.min(99, Math.round(editScoreB) || 0));
    const safeBoardsA = Math.max(0, Math.min(9, Math.round(editBoardsA) || 0));
    const safeBoardsB = Math.max(0, Math.min(9, Math.round(editBoardsB) || 0));
    const safeBoardNum = Math.max(1, Math.min(9, Math.round(editBoardNum) || 1));
    const safeWhite = Math.max(0, Math.min(9, Math.round(editWhiteRem) || 0));
    const safeBlack = Math.max(0, Math.min(9, Math.round(editBlackRem) || 0));
    const safeDuesA = Math.max(0, Math.min(9, Math.round(editDuesA) || 0));
    const safeDuesB = Math.max(0, Math.min(9, Math.round(editDuesB) || 0));

    setScoreA(safeScoreA);
    setScoreB(safeScoreB);
    setBoardsWonA(safeBoardsA);
    setBoardsWonB(safeBoardsB);
    setCurrentBoardNum(safeBoardNum);
    setWhiteRemaining(safeWhite);
    setBlackRemaining(safeBlack);
    setDuesA(safeDuesA);
    setDuesB(safeDuesB);

    if (editQueenState === 'on_board') {
      setQueenPocketed(false);
      setQueenCovered(false);
      setQueenClaimedBy(null);
    } else if (editQueenState === 'pocketed_A') {
      setQueenPocketed(true);
      setQueenCovered(false);
      setQueenClaimedBy('playerA');
    } else if (editQueenState === 'pocketed_B') {
      setQueenPocketed(true);
      setQueenCovered(false);
      setQueenClaimedBy('playerB');
    } else if (editQueenState === 'covered_A') {
      setQueenPocketed(true);
      setQueenCovered(true);
      setQueenClaimedBy('playerA');
    } else {
      setQueenPocketed(true);
      setQueenCovered(true);
      setQueenClaimedBy('playerB');
    }

    const reasonText = editReason.trim();
    const updatedNotes = reasonText
      ? refereeNotes
        ? `${refereeNotes} | Score Edit: ${reasonText}`
        : `Score Edit: ${reasonText}`
      : refereeNotes;
    if (reasonText) {
      setRefereeNotes(updatedNotes);
    }

    const corrAct: ScoringAction = {
      id: `act-corr-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      playerId: match.playerAId,
      playerName: 'Umpire',
      actionType: 'foul_technical',
      pointsDelta: 0,
      description: `Score corrected to ${safeScoreA} - ${safeScoreB} (Boards ${safeBoardsA}-${safeBoardsB}, W:${safeWhite} B:${safeBlack})${
        reasonText ? ` · ${reasonText}` : ''
      }.`
    };
    setActionHistory((prev) => [corrAct, ...prev]);

    try {
      const patch: Partial<CarromMatch> = {
        scoreA: safeScoreA,
        scoreB: safeScoreB,
        boardsWonA: safeBoardsA,
        boardsWonB: safeBoardsB,
        currentBoard: safeBoardNum,
        refereeNotes: updatedNotes
      };
      if (match.status === 'completed') {
        const winnerIsA =
          safeScoreA > safeScoreB || (safeScoreA === safeScoreB && safeBoardsA >= safeBoardsB);
        patch.winnerId = winnerIsA ? match.playerAId : match.playerBId;
        patch.winnerName = winnerIsA ? match.playerAName : match.playerBName;
      }
      await CarromDbService.updateMatch(match.id, patch);
      setCorrectionBanner(`Score updated to ${safeScoreA} - ${safeScoreB} and saved.`);
      setIsEditingScore(false);
    } catch (err) {
      console.warn('Score correction sync notice:', err);
      setCorrectionBanner(`Score updated locally to ${safeScoreA} - ${safeScoreB}.`);
      setIsEditingScore(false);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const logAction = (actionType: ScoringAction['actionType'], description: string, delta: number = 0) => {
    const act: ScoringAction = {
      id: `act-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toLocaleTimeString(),
      playerId: currentTurn === 'playerA' ? match.playerAId : match.playerBId,
      playerName: activePlayerName,
      actionType,
      pointsDelta: delta,
      description
    };
    setActionHistory((prev) => [act, ...prev]);
  };

  // 1. Pocket Own Piece
  const handlePocketOwn = () => {
    if (currentTurn === 'playerA') {
      if (whiteRemaining <= 0) return;
      pushUndoSnapshot();
      setCorrectionBanner(null);
      const nextRemaining = whiteRemaining - 1;
      setWhiteRemaining(nextRemaining);
      logAction('pocket_white', `${match.playerAName} pocketed 1 White carromman. (Remaining: ${nextRemaining})`);

      if (queenPocketed && !queenCovered && queenClaimedBy === 'playerA') {
        setQueenCovered(true);
        logAction('pocket_cover', `Queen successfully covered by ${match.playerAName}! (3 pts secured)`);
      }

      if (nextRemaining === 0) {
        checkBoardFinished('playerA', blackRemaining);
      }
    } else {
      if (blackRemaining <= 0) return;
      pushUndoSnapshot();
      setCorrectionBanner(null);
      const nextRemaining = blackRemaining - 1;
      setBlackRemaining(nextRemaining);
      logAction('pocket_black', `${match.playerBName} pocketed 1 Black carromman. (Remaining: ${nextRemaining})`);

      if (queenPocketed && !queenCovered && queenClaimedBy === 'playerB') {
        setQueenCovered(true);
        logAction('pocket_cover', `Queen successfully covered by ${match.playerBName}! (3 pts secured)`);
      }

      if (nextRemaining === 0) {
        checkBoardFinished('playerB', whiteRemaining);
      }
    }
  };

  // 2. Pocket Opponent Piece
  const handlePocketOpponent = () => {
    if (currentTurn === 'playerA') {
      if (blackRemaining <= 0) return;
      pushUndoSnapshot();
      setCorrectionBanner(null);
      setBlackRemaining((b) => b - 1);
      logAction('pocket_black', `${match.playerAName} pocketed opponent's Black piece. Black gets 1 point.`);
    } else {
      if (whiteRemaining <= 0) return;
      pushUndoSnapshot();
      setCorrectionBanner(null);
      setWhiteRemaining((w) => w - 1);
      logAction('pocket_white', `${match.playerBName} pocketed opponent's White piece. White gets 1 point.`);
    }
  };

  // 3. Pocket Queen
  const handlePocketQueen = () => {
    if (queenPocketed || queenCovered) return;
    pushUndoSnapshot();
    setCorrectionBanner(null);
    setQueenPocketed(true);
    setQueenClaimedBy(currentTurn);
    logAction('pocket_queen', `${activePlayerName} pocketed the Queen! Must pocket cover piece.`);
  };

  // 4. Missed Cover / Queen Return to Center
  const handleQueenMissed = () => {
    if (!queenPocketed || queenCovered) return;
    pushUndoSnapshot();
    setCorrectionBanner(null);
    setQueenPocketed(false);
    setQueenClaimedBy(null);
    logAction('foul_technical', `Cover missed! Queen returned to Center Circle.`);
    switchTurnInternal();
  };

  // 5. Striker Pocketed (Due Foul - ICF Law 11)
  const handleStrikerFoul = () => {
    pushUndoSnapshot();
    setCorrectionBanner(null);
    if (currentTurn === 'playerA') {
      setDuesA((d) => d + 1);
      logAction('pocket_striker', `Foul: ${match.playerAName} pocketed Striker. 1 Due carromman incurred. Turn lost.`);
    } else {
      setDuesB((d) => d + 1);
      logAction('pocket_striker', `Foul: ${match.playerBName} pocketed Striker. 1 Due carromman incurred. Turn lost.`);
    }
    switchTurnInternal();
  };

  // 6. Technical Foul / Sitting boundary
  const handleTechnicalFoul = () => {
    pushUndoSnapshot();
    setCorrectionBanner(null);
    logAction('foul_technical', `Technical Foul called on ${activePlayerName}. Turn passes to opponent.`);
    switchTurnInternal();
  };

  const switchTurnInternal = () => {
    const nextTurn = currentTurn === 'playerA' ? 'playerB' : 'playerA';
    setCurrentTurn(nextTurn);
    logAction(
      'turn_passed',
      `Turn passed to ${nextTurn === 'playerA' ? match.playerAName : match.playerBName} (${
        nextTurn === 'playerA' ? 'White' : 'Black'
      }).`
    );
  };

  // Switch Turn (with undo snapshot)
  const switchTurn = () => {
    pushUndoSnapshot();
    setCorrectionBanner(null);
    switchTurnInternal();
  };

  // Check Board Win and calculate points per ICF Law 15
  const checkBoardFinished = (winner: 'playerA' | 'playerB', opponentRemaining: number) => {
    let points = opponentRemaining;

    const currentWinnerScore = winner === 'playerA' ? scoreA : scoreB;
    let queenBonus = false;
    if (queenClaimedBy === winner && queenCovered) {
      if (currentWinnerScore < 21) {
        points += 3;
        queenBonus = true;
      }
    }

    setBoardEndModal({
      show: true,
      winner,
      pointsAwarded: points,
      reason: `${winner === 'playerA' ? match.playerAName : match.playerBName} cleared all pieces! ${opponentRemaining} opponent pieces remaining ${queenBonus ? '+ 3 Queen points' : ''}.`
    });

    confetti({
      particleCount: 50,
      spread: 60,
      origin: { y: 0.6 }
    });
  };

  // Confirm Board Result and Update Match Score
  const confirmBoardResult = () => {
    if (!boardEndModal) return;
    pushUndoSnapshot();

    let newScoreA = scoreA;
    let newScoreB = scoreB;
    let newBoardsWonA = boardsWonA;
    let newBoardsWonB = boardsWonB;

    if (boardEndModal.winner === 'playerA') {
      newScoreA += boardEndModal.pointsAwarded;
      newBoardsWonA += 1;
      setScoreA(newScoreA);
      setBoardsWonA(newBoardsWonA);
    } else {
      newScoreB += boardEndModal.pointsAwarded;
      newBoardsWonB += 1;
      setScoreB(newScoreB);
      setBoardsWonB(newBoardsWonB);
    }

    const matchWonByA = newScoreA >= match.targetPoints || newBoardsWonA >= 2;
    const matchWonByB = newScoreB >= match.targetPoints || newBoardsWonB >= 2;

    const updates: Partial<CarromMatch> = {
      scoreA: newScoreA,
      scoreB: newScoreB,
      boardsWonA: newBoardsWonA,
      boardsWonB: newBoardsWonB,
      currentBoard: currentBoardNum + 1,
      refereeNotes,
      status: matchWonByA || matchWonByB ? 'completed' : 'live'
    };

    if (matchWonByA || matchWonByB) {
      updates.winnerId = matchWonByA ? match.playerAId : match.playerBId;
      updates.winnerName = matchWonByA ? match.playerAName : match.playerBName;
      updates.completedAt = new Date().toISOString();
    }

    CarromDbService.updateMatch(match.id, updates)
      .then(() => {
        if (matchWonByA || matchWonByB) {
          return CarromDbService.advanceRoundIfReady(
            match.tournamentId,
            match.category,
            match.roundIndex
          );
        }
        return null;
      })
      .catch((err) => {
        console.warn('Match score sync notice:', err);
      });

    setWhiteRemaining(9);
    setBlackRemaining(9);
    setQueenPocketed(false);
    setQueenCovered(false);
    setQueenClaimedBy(null);
    setDuesA(0);
    setDuesB(0);
    setCurrentBoardNum((b) => b + 1);
    setCurrentTurn(currentBoardNum % 2 === 0 ? 'playerA' : 'playerB');
    setBoardEndModal(null);

    logAction('board_win', `Board ${currentBoardNum} finalized. Score: ${newScoreA} - ${newScoreB}.`);
  };

  // Publish / Save match state to database
  const handleSaveMatch = async () => {
    try {
      await CarromDbService.updateMatch(match.id, {
        scoreA,
        scoreB,
        boardsWonA,
        boardsWonB,
        currentBoard: currentBoardNum,
        refereeNotes,
        status: match.status
      });
    } catch (err) {
      console.warn('Match save sync notice:', err);
    }
    onClose();
  };

  const handleConcludeAndAdvance = async () => {
    const winnerSide: 'playerA' | 'playerB' =
      scoreA > scoreB || (scoreA === scoreB && boardsWonA >= boardsWonB)
        ? 'playerA'
        : 'playerB';
    try {
      await CarromDbService.recordMatchResultAndAdvance({
        match,
        scoreA,
        scoreB,
        boardsWonA: winnerSide === 'playerA' ? Math.max(1, boardsWonA) : boardsWonA,
        boardsWonB: winnerSide === 'playerB' ? Math.max(1, boardsWonB) : boardsWonB,
        winnerSide,
        refereeNotes
      });
    } catch (err) {
      console.warn('Conclude match sync notice:', err);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-[#0f172a] border border-slate-700/80 rounded-2xl shadow-2xl text-slate-100 flex flex-col max-h-[94dvh] overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 bg-slate-900 border-b border-slate-800">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="flex h-2.5 w-2.5 rounded-full bg-red-500 animate-ping shrink-0" />
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-red-400 shrink-0">
              Live Umpire
            </span>
            <span className="text-xs text-slate-400 truncate">• {match.tournamentName}</span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="text-[11px] sm:text-xs font-semibold px-2 py-0.5 rounded bg-slate-800 text-amber-400 border border-amber-500/30 whitespace-nowrap tabular-nums">
              Board {currentBoardNum}/{match.maxBoards}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Close scorecard"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Match Score Banner */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-3 sm:p-4 border-b border-slate-800">
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4">
            {/* Player A */}
            <div className="flex items-center gap-2 sm:gap-3 justify-end text-right min-w-0">
              <div className="min-w-0">
                <div className="font-bold text-xs sm:text-lg flex items-center justify-end gap-1.5 min-w-0">
                  <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-white ring-1 ring-slate-400 shrink-0" />
                  <span className="truncate">{match.playerAName}</span>
                </div>
                <div className="text-[11px] sm:text-xs text-slate-400 truncate">
                  {match.playerAClub || 'Player (White)'}
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-emerald-400 tabular-nums">
                  Boards: {boardsWonA}
                </div>
              </div>
              <img
                src={match.playerAPhoto || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80'}
                alt={match.playerAName}
                className="w-9 h-9 sm:w-12 sm:h-12 rounded-full object-cover ring-2 ring-slate-600 shrink-0"
              />
            </div>

            {/* Score Center + Quick Edit Score Trigger */}
            <div className="shrink-0 text-center flex flex-col items-center gap-1.5">
              <div className="bg-slate-950/80 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl border border-slate-700/60 inline-block shadow-inner">
                <div className="text-lg sm:text-3xl font-black tracking-tight text-white flex items-center justify-center gap-1 sm:gap-1.5 tabular-nums">
                  <span>{scoreA}</span>
                  <span className="text-red-500 text-sm sm:text-lg">-</span>
                  <span>{scoreB}</span>
                </div>
                <div className="text-[9px] sm:text-[10px] text-amber-400 font-bold uppercase tracking-wider whitespace-nowrap tabular-nums">
                  Target: {match.targetPoints}
                </div>
              </div>

              <button
                type="button"
                onClick={() => (isEditingScore ? setIsEditingScore(false) : openScoreEditor())}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] sm:text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                  isEditingScore
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-900/90 hover:bg-slate-800 text-amber-300 border-amber-500/30'
                }`}
              >
                <Pencil className="w-3 h-3" />
                {isEditingScore ? 'Close Editor' : 'Edit Score'}
              </button>
            </div>

            {/* Player B */}
            <div className="flex items-center gap-2 sm:gap-3 justify-start text-left min-w-0">
              <img
                src={match.playerBPhoto || 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=80'}
                alt={match.playerBName}
                className="w-9 h-9 sm:w-12 sm:h-12 rounded-full object-cover ring-2 ring-slate-600 shrink-0"
              />
              <div className="min-w-0">
                <div className="font-bold text-xs sm:text-lg flex items-center gap-1.5 min-w-0">
                  <span className="truncate">{match.playerBName}</span>
                  <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-black ring-1 ring-slate-500 shrink-0" />
                </div>
                <div className="text-[11px] sm:text-xs text-slate-400 truncate">
                  {match.playerBClub || 'Player (Black)'}
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-emerald-400 tabular-nums">
                  Boards: {boardsWonB}
                </div>
              </div>
            </div>
          </div>

          {/* Inline Score & Piece Correction Panel (for mishaps or wrong touch) */}
          {isEditingScore && (
            <form
              onSubmit={handleApplyScoreCorrection}
              className="mt-3 pt-3 border-t border-slate-700/80 bg-slate-950/75 rounded-xl p-3 sm:p-3.5 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-amber-300 flex items-center gap-1.5">
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Correct Score &amp; Board Pieces (Wrong Touch / Mishap)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditingScore(false)}
                  className="text-[11px] text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Player A Score & Boards */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2.5 space-y-2">
                  <div className="font-semibold text-white truncate">{match.playerAName} (White)</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Points</label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditScoreA((v) => Math.max(0, v - 1))}
                          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                          aria-label="Decrease Player A score"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={99}
                          value={editScoreA}
                          onChange={(e) => setEditScoreA(Number(e.target.value))}
                          className="w-full min-w-0 text-center bg-slate-950 border border-slate-700 rounded py-1 font-mono font-bold text-white tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => setEditScoreA((v) => Math.min(99, v + 1))}
                          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                          aria-label="Increase Player A score"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Boards Won</label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditBoardsA((v) => Math.max(0, v - 1))}
                          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={9}
                          value={editBoardsA}
                          onChange={(e) => setEditBoardsA(Number(e.target.value))}
                          className="w-full min-w-0 text-center bg-slate-950 border border-slate-700 rounded py-1 font-mono font-bold text-white tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => setEditBoardsA((v) => Math.min(9, v + 1))}
                          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Player B Score & Boards */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2.5 space-y-2">
                  <div className="font-semibold text-white truncate">{match.playerBName} (Black)</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Points</label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditScoreB((v) => Math.max(0, v - 1))}
                          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                          aria-label="Decrease Player B score"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={99}
                          value={editScoreB}
                          onChange={(e) => setEditScoreB(Number(e.target.value))}
                          className="w-full min-w-0 text-center bg-slate-950 border border-slate-700 rounded py-1 font-mono font-bold text-white tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => setEditScoreB((v) => Math.min(99, v + 1))}
                          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                          aria-label="Increase Player B score"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Boards Won</label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditBoardsB((v) => Math.max(0, v - 1))}
                          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={9}
                          value={editBoardsB}
                          onChange={(e) => setEditBoardsB(Number(e.target.value))}
                          className="w-full min-w-0 text-center bg-slate-950 border border-slate-700 rounded py-1 font-mono font-bold text-white tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => setEditBoardsB((v) => Math.min(9, v + 1))}
                          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Board Pieces & Queen Correction */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Board #</label>
                  <input
                    type="number"
                    min={1}
                    max={9}
                    value={editBoardNum}
                    onChange={(e) => setEditBoardNum(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">White Left</label>
                  <input
                    type="number"
                    min={0}
                    max={9}
                    value={editWhiteRem}
                    onChange={(e) => setEditWhiteRem(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Black Left</label>
                  <input
                    type="number"
                    min={0}
                    max={9}
                    value={editBlackRem}
                    onChange={(e) => setEditBlackRem(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Dues A / B</label>
                  <div className="grid grid-cols-2 gap-1">
                    <input
                      type="number"
                      min={0}
                      max={9}
                      title="Player A Dues"
                      value={editDuesA}
                      onChange={(e) => setEditDuesA(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-1 text-white font-mono tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      max={9}
                      title="Player B Dues"
                      value={editDuesB}
                      onChange={(e) => setEditDuesB(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-1 text-white font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] text-slate-400 mb-1">Queen Status</label>
                  <select
                    value={editQueenState}
                    onChange={(e) =>
                      setEditQueenState(
                        e.target.value as
                          | 'on_board'
                          | 'pocketed_A'
                          | 'pocketed_B'
                          | 'covered_A'
                          | 'covered_B'
                      )
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white"
                  >
                    <option value="on_board">On Board (Center)</option>
                    <option value="pocketed_A">Pocketed by {match.playerAName.split(' ')[0]}</option>
                    <option value="covered_A">Covered by {match.playerAName.split(' ')[0]}</option>
                    <option value="pocketed_B">Pocketed by {match.playerBName.split(' ')[0]}</option>
                    <option value="covered_B">Covered by {match.playerBName.split(' ')[0]}</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  maxLength={120}
                  placeholder="Optional reason (e.g. Accidental double tap, wrong piece pocketed)"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500"
                />
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs whitespace-nowrap disabled:opacity-50"
                >
                  {isSavingEdit ? 'Saving...' : 'Apply & Save Correction'}
                </button>
              </div>
            </form>
          )}

          {correctionBanner && !isEditingScore && (
            <div className="mt-2.5 px-3 py-1.5 rounded-lg bg-emerald-950/50 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {correctionBanner}
              </span>
              <button
                type="button"
                onClick={() => setCorrectionBanner(null)}
                className="text-emerald-400 hover:text-white text-[10px] font-semibold"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>

        {/* Main Content: Left Carrom Board Visual, Right Referee Scoring Pad */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-y-auto p-3 sm:p-4 gap-3 sm:gap-4">
          {/* Left Column: Visual Carrom Board */}
          <div className="md:col-span-5 flex flex-col items-center justify-center bg-slate-950/50 p-2.5 sm:p-3 rounded-xl border border-slate-800 min-w-0">
            <CarromBoardView
              whiteRemaining={whiteRemaining}
              blackRemaining={blackRemaining}
              queenPocketed={queenPocketed}
              queenCovered={queenCovered}
              currentTurn={currentTurn}
              playerAName={match.playerAName}
              playerBName={match.playerBName}
              duesA={duesA}
              duesB={duesB}
            />

            {/* Turn Banner */}
            <div className="mt-3 w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-slate-400 shrink-0">Turn:</span>
                <span className="font-bold text-red-400 flex items-center gap-1 truncate">
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {activePlayerName} ({activePlayerColor})
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={switchTurn}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-medium transition-all shrink-0"
              >
                Pass Turn →
              </button>
            </div>
          </div>

          {/* Right Column: Scoring Actions & Event Log */}
          <div className="md:col-span-7 flex flex-col gap-3 min-w-0">
            {/* Scoring Action Buttons */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 shadow-sm">
              <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <span>Referee Digital Keypad</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleUndoLastAction}
                    disabled={undoStack.length === 0}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold normal-case tracking-normal border transition-colors ${
                      undoStack.length > 0
                        ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300'
                        : 'bg-slate-800/50 border-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                    title="Undo last wrong touch or tap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Undo{undoStack.length > 0 ? ` (${undoStack.length})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={openScoreEditor}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold normal-case tracking-normal bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
                    title="Manually edit points, boards, or remaining pieces"
                  >
                    <Pencil className="w-3 h-3 text-amber-400" />
                    Edit Score
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {/* Pocket Own Carromman */}
                <button
                  type="button"
                  onClick={handlePocketOwn}
                  className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-emerald-600/20 border border-emerald-500/30 hover:bg-emerald-600/30 active:scale-95 transition-all text-emerald-300 font-semibold text-xs"
                >
                  <div className="text-base font-black mb-0.5">+{activePlayerColor}</div>
                  <span>Pocket Own Piece</span>
                </button>

                {/* Pocket Queen */}
                <button
                  type="button"
                  onClick={handlePocketQueen}
                  disabled={queenPocketed || queenCovered}
                  className={`flex flex-col items-center justify-center p-2.5 rounded-xl border font-semibold text-xs transition-all ${
                    queenPocketed || queenCovered
                      ? 'bg-slate-800/40 border-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-red-600/20 border-red-500/30 hover:bg-red-600/30 text-red-300 active:scale-95'
                  }`}
                >
                  <div className="text-base font-black mb-0.5">👑 Red Queen</div>
                  <span>{queenCovered ? 'Covered' : queenPocketed ? 'Pocketed' : 'Pocket Queen'}</span>
                </button>

                {/* Cover Missed / Replace Queen */}
                <button
                  type="button"
                  onClick={handleQueenMissed}
                  disabled={!queenPocketed || queenCovered}
                  className={`flex flex-col items-center justify-center p-2.5 rounded-xl border font-semibold text-xs transition-all ${
                    !queenPocketed || queenCovered
                      ? 'bg-slate-800/40 border-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-amber-600/20 border-amber-500/30 hover:bg-amber-600/30 text-amber-300 active:scale-95'
                  }`}
                >
                  <div className="text-base font-black mb-0.5">↩ Replace Q</div>
                  <span>Cover Missed</span>
                </button>

                {/* Pocket Opponent Piece */}
                <button
                  type="button"
                  onClick={handlePocketOpponent}
                  className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 font-semibold text-xs active:scale-95 transition-all"
                >
                  <div className="text-base font-black mb-0.5">Opponent Pc</div>
                  <span>Pocket Opponent</span>
                </button>

                {/* Striker Due Foul */}
                <button
                  type="button"
                  onClick={handleStrikerFoul}
                  className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-rose-600/20 border border-rose-500/30 hover:bg-rose-600/30 text-rose-300 font-semibold text-xs active:scale-95 transition-all"
                >
                  <div className="text-base font-black mb-0.5">⚠️ Striker Foul</div>
                  <span>+1 Due Carromman</span>
                </button>

                {/* Technical Foul */}
                <button
                  type="button"
                  onClick={handleTechnicalFoul}
                  className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 font-semibold text-xs active:scale-95 transition-all"
                >
                  <div className="text-base font-black mb-0.5">Posture Foul</div>
                  <span>Line / Boundary</span>
                </button>
              </div>
            </div>

            {/* Quick Finish Board Trigger */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs">
              <span className="text-slate-400">Force Clear / White or Black Slam:</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => checkBoardFinished('playerA', blackRemaining)}
                  className="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white rounded font-medium transition-all"
                >
                  {match.playerAName.split(' ')[0]} Clears
                </button>
                <button
                  type="button"
                  onClick={() => checkBoardFinished('playerB', whiteRemaining)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-medium transition-all"
                >
                  {match.playerBName.split(' ')[0]} Clears
                </button>
              </div>
            </div>

            {/* Match Event History Log */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex-1 flex flex-col min-h-[140px] max-h-[180px] overflow-hidden">
              <div className="flex items-center justify-between text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">
                <span className="flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-red-400" />
                  Live Event Feed
                </span>
                <span className="text-[10px] text-slate-500 tabular-nums">{actionHistory.length} events logged</span>
              </div>
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-xs">
                {actionHistory.map((act) => (
                  <div key={act.id} className="flex items-start gap-2 py-1 px-2 rounded bg-slate-950/60 border border-slate-800/80">
                    <span className="text-[10px] text-slate-500 font-mono shrink-0 mt-0.5 tabular-nums">{act.timestamp}</span>
                    <span className="text-slate-200 flex-1">{act.description}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Referee Notes */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Referee match remarks or incident notes..."
                value={refereeNotes}
                onChange={(e) => setRefereeNotes(e.target.value)}
                className="w-full sm:flex-1 min-w-0 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-red-500"
              />
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSaveMatch}
                  className="flex-1 sm:flex-none justify-center px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Save Scores
                </button>
                {isRefereeOrOrganiser && match.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={handleConcludeAndAdvance}
                    className="flex-1 sm:flex-none justify-center px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 shrink-0"
                  >
                    <Award className="w-3.5 h-3.5" />
                    Finish &amp; Advance Winner
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Board Win Confirmation Popup */}
        {boardEndModal && (
          <div className="absolute inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 text-center shadow-2xl animate-in zoom-in-95">
              <div className="w-16 h-16 rounded-full bg-amber-500/20 border-2 border-amber-400 text-amber-400 flex items-center justify-center mx-auto mb-4">
                <Award className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-black text-white mb-1">Board {currentBoardNum} Completed!</h3>
              <p className="text-xs text-slate-400 mb-4">{boardEndModal.reason}</p>

              <div className="bg-slate-950 rounded-xl p-4 border border-slate-800 mb-6">
                <div className="text-xs text-slate-400 uppercase font-semibold">Points Awarded to Winner</div>
                <div className="text-3xl font-black text-emerald-400 mt-1 tabular-nums">+{boardEndModal.pointsAwarded} Points</div>
                <div className="text-xs text-slate-300 mt-1">
                  Winner: {boardEndModal.winner === 'playerA' ? match.playerAName : match.playerBName}
                </div>
              </div>

              <div className="flex gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => setBoardEndModal(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-300 text-xs font-semibold hover:bg-slate-800"
                >
                  Cancel / Recheck
                </button>
                <button
                  type="button"
                  onClick={confirmBoardResult}
                  className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-lg transition-all"
                >
                  Confirm &amp; Update Scorecard
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
