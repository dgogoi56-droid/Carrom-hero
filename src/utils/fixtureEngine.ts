import {
  CarromMatch,
  NotificationItem,
  Tournament,
  TournamentCategory
} from '../types';

export interface AdvancingPlayer {
  uid: string;
  displayName: string;
  club?: string;
  photoURL?: string;
}

export interface DrawSeedSlot {
  uid: string;
  displayName: string;
  club: string;
  photoURL?: string;
  points: number;
  isBye?: boolean;
}

export interface MatchScheduleConfig {
  mode: 'auto' | 'manual';
  startIso: string;
  intervalMinutes: number;
  parallelBoards: number;
  manualTimes?: Record<number, string>;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

export const toLocalDatePart = (iso?: string): string => {
  const date = iso ? new Date(iso) : new Date();
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  return `${safe.getFullYear()}-${pad2(safe.getMonth() + 1)}-${pad2(safe.getDate())}`;
};

export const toLocalTimePart = (iso?: string): string => {
  const date = iso ? new Date(iso) : new Date();
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  return `${pad2(safe.getHours())}:${pad2(safe.getMinutes())}`;
};

export const combineLocalDateTimeToIso = (
  dateStr: string,
  timeStr: string,
  fallbackIso?: string
): string => {
  if (dateStr && timeStr) {
    const parsed = new Date(`${dateStr}T${timeStr}`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  if (fallbackIso) {
    const fb = new Date(fallbackIso);
    if (!Number.isNaN(fb.getTime())) return fb.toISOString();
  }
  return new Date().toISOString();
};

export const getDefaultScheduleStart = (
  tournament?: Pick<Tournament, 'startDate'>
): { date: string; time: string; iso: string } => {
  if (tournament?.startDate && /^\d{4}-\d{2}-\d{2}$/.test(tournament.startDate)) {
    const candidate = new Date(`${tournament.startDate}T09:00`);
    if (!Number.isNaN(candidate.getTime())) {
      return {
        date: tournament.startDate,
        time: '09:00',
        iso: candidate.toISOString()
      };
    }
  }
  const now = new Date();
  const rounded = new Date(now.getTime());
  rounded.setSeconds(0, 0);
  const mins = rounded.getMinutes();
  const addMins = mins < 30 ? 30 - mins : 60 - mins;
  rounded.setMinutes(mins + addMins);
  const iso = rounded.toISOString();
  return {
    date: toLocalDatePart(iso),
    time: toLocalTimePart(iso),
    iso
  };
};

export const computeAutoSlot = (
  slotIndex: number,
  startIso: string,
  intervalMinutes: number,
  parallelBoards: number
): { scheduledTime: string; boardNumber: number } => {
  const baseDate = new Date(startIso);
  const baseMs = Number.isNaN(baseDate.getTime()) ? Date.now() : baseDate.getTime();
  const safeInterval = Math.max(5, Math.min(720, Math.round(intervalMinutes) || 30));
  const safeBoards = Math.max(1, Math.min(32, Math.round(parallelBoards) || 1));
  const waveIndex = Math.floor(Math.max(0, slotIndex) / safeBoards);
  const boardNumber = (Math.max(0, slotIndex) % safeBoards) + 1;
  const scheduledTime = new Date(baseMs + waveIndex * safeInterval * 60 * 1000).toISOString();
  return { scheduledTime, boardNumber };
};

export const formatMatchDateTime = (iso?: string): string => {
  if (!iso) return 'TBD';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'TBD';
  const datePart = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short'
  });
  const timePart = date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit'
  });
  return `${datePart} · ${timePart}`;
};

export const nextPowerOfTwo = (n: number): number => {
  if (n <= 2) return 2;
  let p = 2;
  while (p < n && p < 128) {
    p *= 2;
  }
  return p;
};

export const getRoundMetaForDrawSize = (
  drawSize: number,
  matchNum: number
): { roundName: string; roundIndex: number } => {
  if (drawSize <= 2) return { roundName: 'Grand Final', roundIndex: 4 };
  if (drawSize === 4) return { roundName: `Semifinal ${matchNum}`, roundIndex: 3 };
  if (drawSize === 8) return { roundName: `Quarterfinal ${matchNum}`, roundIndex: 2 };
  if (drawSize === 16) return { roundName: `Round of 16 · Match ${matchNum}`, roundIndex: 1 };
  if (drawSize === 32) return { roundName: `Round of 32 · Match ${matchNum}`, roundIndex: 0 };
  if (drawSize === 64) return { roundName: `Round of 64 · Match ${matchNum}`, roundIndex: -1 };
  return { roundName: `Round of 128 · Match ${matchNum}`, roundIndex: -2 };
};

export const getRoundLabelByIndex = (
  roundIndex: number,
  sampleRoundName?: string
): string => {
  if (sampleRoundName?.startsWith('League Round')) {
    const parts = sampleRoundName.split('·');
    return parts[0].trim();
  }
  switch (roundIndex) {
    case -2:
      return 'Round of 128';
    case -1:
      return 'Round of 64';
    case 0:
      return 'Round of 32';
    case 1:
      return 'Round of 16';
    case 2:
      return 'Quarterfinals';
    case 3:
      return 'Semifinals';
    case 4:
      return 'Grand Final';
    default:
      return `Round ${roundIndex}`;
  }
};

/**
 * Standard seeded bracket placement order so #1 and #2 stay on opposite halves
 * and top seeds receive BYEs first when drawSize > playerCount.
 */
export const buildStandardSeedOrder = (drawSize: number): number[] => {
  let order = [1, 2];
  while (order.length < drawSize) {
    const nextSize = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed);
      expanded.push(nextSize + 1 - seed);
    }
    order = expanded;
  }
  return order;
};

export const getValidBracketSizes = (playerCount: number): number[] => {
  if (playerCount <= 2) return [2];
  const auto = nextPowerOfTwo(playerCount);
  const candidates = [2, 4, 8, 16, 32, 64, 128];
  const valid = candidates.filter((s) => s >= playerCount && s / 2 < playerCount);
  return valid.length > 0 ? valid : [auto];
};

export const generateCategoryFixtures = (params: {
  tournament: Tournament;
  category: TournamentCategory;
  pool: DrawSeedSlot[];
  seedingMethod: 'order' | 'ranking' | 'random';
  bracketMode: 'auto' | number;
  drawFormat?: 'knockout' | 'round_robin';
  publisherUid?: string;
  scheduleConfig?: MatchScheduleConfig;
}): {
  matches: CarromMatch[];
  notifications: NotificationItem[];
  notifiedCount: number;
  drawSizeUsed: number;
  realMatchCount: number;
  byeMatchCount: number;
} => {
  const {
    tournament,
    category,
    pool,
    seedingMethod,
    bracketMode,
    drawFormat = tournament.format === 'round_robin' || tournament.format === 'league'
      ? 'round_robin'
      : 'knockout',
    publisherUid,
    scheduleConfig
  } = params;

  const seededPool = [...pool];
  if (seedingMethod === 'ranking') {
    seededPool.sort((a, b) => b.points - a.points);
  } else if (seedingMethod === 'random') {
    for (let i = seededPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [seededPool[i], seededPool[j]] = [seededPool[j], seededPool[i]];
    }
  }

  const nowTs = Date.now();
  const defaultStart = getDefaultScheduleStart(tournament);
  const effectiveStartIso = scheduleConfig?.startIso || defaultStart.iso;
  const effectiveInterval = scheduleConfig?.intervalMinutes ?? 30;
  const effectiveBoards = scheduleConfig?.parallelBoards ?? (drawFormat === 'round_robin' ? 4 : 2);
  const manualTimes = scheduleConfig?.mode === 'manual' ? scheduleConfig.manualTimes : undefined;

  const resolveMatchSchedule = (
    matchIdx: number,
    realSlotIdx: number,
    fallbackBoardNumber: number
  ): { scheduledTime: string; boardNumber: number; timeLabel: string } => {
    const autoSlot = computeAutoSlot(
      realSlotIdx,
      effectiveStartIso,
      effectiveInterval,
      effectiveBoards
    );
    const manualIso = manualTimes?.[matchIdx];
    const parsedManual = manualIso ? new Date(manualIso) : null;
    const scheduledTime =
      parsedManual && !Number.isNaN(parsedManual.getTime())
        ? parsedManual.toISOString()
        : autoSlot.scheduledTime;
    const boardNumber = scheduleConfig ? autoSlot.boardNumber : fallbackBoardNumber;
    return {
      scheduledTime,
      boardNumber,
      timeLabel: formatMatchDateTime(scheduledTime)
    };
  };

  const generatedMatches: CarromMatch[] = [];
  const notifications: NotificationItem[] = [];
  const notifiedPlayerIds = new Set<string>();
  let drawSizeUsed = seededPool.length;
  let realMatchCount = 0;
  let byeMatchCount = 0;

  if (drawFormat === 'round_robin') {
    // Circle Method Round Robin
    const participants: DrawSeedSlot[] = [...seededPool];
    if (participants.length % 2 === 1) {
      participants.push({
        uid: `bye-rr-${nowTs}`,
        displayName: 'BYE',
        club: 'Rest Round',
        points: -1,
        isBye: true
      });
    }

    const n = participants.length;
    const totalRounds = n - 1;
    const half = n / 2;
    const rotation = participants.slice(1);
    let boardCounter = 0;

    for (let r = 0; r < totalRounds; r++) {
      const currentOrder = [participants[0], ...rotation];
      for (let i = 0; i < half; i++) {
        const pA = currentOrder[i];
        const pB = currentOrder[n - 1 - i];
        if (pA.isBye || pB.isBye) continue;

        const matchIdx = generatedMatches.length;
        const slotIdx = realMatchCount;
        boardCounter += 1;
        realMatchCount += 1;
        const roundNum = r + 1;
        const { scheduledTime, boardNumber, timeLabel } = resolveMatchSchedule(
          matchIdx,
          slotIdx,
          ((boardCounter - 1) % 8) + 1
        );

        generatedMatches.push({
          id: `match-${tournament.id}-rr-${nowTs}-${boardCounter}`,
          tournamentId: tournament.id,
          tournamentName: tournament.name,
          category,
          roundName: `League Round ${roundNum} · Match ${i + 1}`,
          roundIndex: roundNum,
          matchNumber: boardCounter,
          boardNumber,
          playerAId: pA.uid,
          playerAName: pA.displayName,
          ...(pA.photoURL ? { playerAPhoto: pA.photoURL } : {}),
          playerAClub: pA.club,
          playerBId: pB.uid,
          playerBName: pB.displayName,
          ...(pB.photoURL ? { playerBPhoto: pB.photoURL } : {}),
          playerBClub: pB.club,
          refereeId: 'referee-1',
          refereeName: 'Sunil Deshmukh (Chief Umpire)',
          status: 'scheduled',
          scoreA: 0,
          scoreB: 0,
          boardsWonA: 0,
          boardsWonB: 0,
          currentBoard: 1,
          maxBoards: 3,
          targetPoints: 25,
          rulebookId: tournament.rulebookVersion || 'icf-laws-2024',
          scheduledTime,
          createdAt: new Date().toISOString()
        });

        // Notify players on their opening round match
        if (roundNum === 1) {
          if (!notifiedPlayerIds.has(pA.uid)) {
            notifiedPlayerIds.add(pA.uid);
            notifications.push({
              id: `notif-${nowTs}-rr-a-${boardCounter}`,
              userId: pA.uid,
              title: `League Schedule Ready: ${tournament.name}`,
              message: `${pA.displayName}, you open Round 1 against ${pB.displayName} (${category}) at ${timeLabel}. All ${totalRounds} league rounds are now published.`,
              type: 'match',
              link: tournament.id,
              isRead: false,
              createdAt: new Date().toISOString()
            });
          }
          if (!notifiedPlayerIds.has(pB.uid)) {
            notifiedPlayerIds.add(pB.uid);
            notifications.push({
              id: `notif-${nowTs}-rr-b-${boardCounter}`,
              userId: pB.uid,
              title: `League Schedule Ready: ${tournament.name}`,
              message: `${pB.displayName}, you open Round 1 against ${pA.displayName} (${category}) at ${timeLabel}. All ${totalRounds} league rounds are now published.`,
              type: 'match',
              link: tournament.id,
              isRead: false,
              createdAt: new Date().toISOString()
            });
          }
        }
      }
      // Rotate clockwise keeping index 0 fixed
      const last = rotation.pop();
      if (last) rotation.unshift(last);
    }
  } else {
    // Knockout Draw
    const autoSize = nextPowerOfTwo(seededPool.length);
    const chosen = bracketMode === 'auto' ? autoSize : bracketMode;
    drawSizeUsed =
      chosen >= seededPool.length && chosen / 2 < seededPool.length ? chosen : autoSize;

    const paddedBySeed: DrawSeedSlot[] = [];
    for (let i = 0; i < drawSizeUsed; i++) {
      if (i < seededPool.length) {
        paddedBySeed.push(seededPool[i]);
      } else {
        paddedBySeed.push({
          uid: `bye-${nowTs}-${i + 1}`,
          displayName: 'BYE (Auto Advance)',
          club: 'Tournament Bye',
          points: -1,
          isBye: true
        });
      }
    }

    const seedOrder = buildStandardSeedOrder(drawSizeUsed);
    const matchCount = drawSizeUsed / 2;

    for (let m = 0; m < matchCount; m++) {
      const seedAIdx = seedOrder[m * 2] - 1;
      const seedBIdx = seedOrder[m * 2 + 1] - 1;
      const playerA = paddedBySeed[seedAIdx];
      const playerB = paddedBySeed[seedBIdx];

      if (playerA.isBye && playerB.isBye) continue;

      const isByeMatch = Boolean(playerA.isBye || playerB.isBye);
      const matchIdx = generatedMatches.length;
      const slotIdx = realMatchCount;
      if (isByeMatch) {
        byeMatchCount += 1;
      } else {
        realMatchCount += 1;
      }

      const advancingByePlayer = playerA.isBye ? playerB : playerA;
      const matchOrderNum = generatedMatches.length + 1;
      const { scheduledTime, boardNumber: resolvedBoardNum, timeLabel } = resolveMatchSchedule(
        matchIdx,
        isByeMatch ? Math.max(0, slotIdx - 1) : slotIdx,
        matchOrderNum
      );
      const boardNum = isByeMatch ? matchOrderNum : resolvedBoardNum;
      const { roundName, roundIndex } = getRoundMetaForDrawSize(drawSizeUsed, matchOrderNum);

      generatedMatches.push({
        id: `match-${tournament.id}-${nowTs}-${matchOrderNum}`,
        tournamentId: tournament.id,
        tournamentName: tournament.name,
        category,
        roundName,
        roundIndex,
        matchNumber: matchOrderNum,
        boardNumber: boardNum,
        playerAId: playerA.uid,
        playerAName: playerA.displayName,
        ...(playerA.photoURL ? { playerAPhoto: playerA.photoURL } : {}),
        playerAClub: playerA.club,
        playerBId: playerB.uid,
        playerBName: playerB.displayName,
        ...(playerB.photoURL ? { playerBPhoto: playerB.photoURL } : {}),
        playerBClub: playerB.club,
        refereeId: 'referee-1',
        refereeName: 'Sunil Deshmukh (Chief Umpire)',
        status: isByeMatch ? 'completed' : 'scheduled',
        scoreA: isByeMatch ? (playerA.isBye ? 0 : 25) : 0,
        scoreB: isByeMatch ? (playerB.isBye ? 0 : 25) : 0,
        boardsWonA: isByeMatch ? (playerA.isBye ? 0 : 2) : 0,
        boardsWonB: isByeMatch ? (playerB.isBye ? 0 : 2) : 0,
        ...(isByeMatch
          ? {
              winnerId: advancingByePlayer.uid,
              winnerName: advancingByePlayer.displayName,
              completedAt: new Date().toISOString(),
              refereeNotes: 'Official BYE advancement'
            }
          : {}),
        currentBoard: 1,
        maxBoards: 3,
        targetPoints: 25,
        rulebookId: tournament.rulebookVersion || 'icf-laws-2024',
        scheduledTime,
        createdAt: new Date().toISOString()
      });

      if (!playerA.isBye) {
        notifiedPlayerIds.add(playerA.uid);
        notifications.push({
          id: `notif-${nowTs}-a-${boardNum}`,
          userId: playerA.uid,
          title: `Event Scheduled: ${roundName}`,
          message: playerB.isBye
            ? `${playerA.displayName}, you received an official BYE in ${roundName} of ${tournament.name} (${category}) and advance to the next round.`
            : `${playerA.displayName}, you face ${playerB.displayName} on Board #${boardNum} in ${tournament.name} (${category}) at ${timeLabel}.`,
          type: 'match',
          link: tournament.id,
          isRead: false,
          createdAt: new Date().toISOString()
        });
      }

      if (!playerB.isBye) {
        notifiedPlayerIds.add(playerB.uid);
        notifications.push({
          id: `notif-${nowTs}-b-${boardNum}`,
          userId: playerB.uid,
          title: `Event Scheduled: ${roundName}`,
          message: playerA.isBye
            ? `${playerB.displayName}, you received an official BYE in ${roundName} of ${tournament.name} (${category}) and advance to the next round.`
            : `${playerB.displayName}, you face ${playerA.displayName} on Board #${boardNum} in ${tournament.name} (${category}) at ${timeLabel}.`,
          type: 'match',
          link: tournament.id,
          isRead: false,
          createdAt: new Date().toISOString()
        });
      }
    }
  }

  const playerSummary = seededPool
    .slice(0, 4)
    .map((p) => p.displayName)
    .join(', ');

  notifications.unshift({
    id: `notif-draw-${nowTs}`,
    userId: 'all',
    title: `Fixtures Published: ${tournament.name}`,
    message: `${generatedMatches.length} ${category} match${generatedMatches.length === 1 ? '' : 'es'} published (${playerSummary}${seededPool.length > 4 ? ` +${seededPool.length - 4} more` : ''}). Open Draw & Brackets to view schedules.`,
    type: 'tournament',
    link: tournament.id,
    isRead: false,
    createdAt: new Date().toISOString()
  });

  if (publisherUid && !notifiedPlayerIds.has(publisherUid)) {
    notifications.push({
      id: `notif-org-${nowTs}`,
      userId: publisherUid,
      title: 'Draw Published & Players Notified',
      message: `Published ${generatedMatches.length} ${category} fixture${generatedMatches.length === 1 ? '' : 's'} for ${tournament.name} and notified ${notifiedPlayerIds.size} player${notifiedPlayerIds.size === 1 ? '' : 's'}.`,
      type: 'tournament',
      link: tournament.id,
      isRead: false,
      createdAt: new Date().toISOString()
    });
  }

  return {
    matches: generatedMatches,
    notifications,
    notifiedCount: notifiedPlayerIds.size,
    drawSizeUsed,
    realMatchCount,
    byeMatchCount
  };
};

/**
 * Generates the next knockout round matches & notifications from a completed round's matches,
 * or crowns the Round Robin League leader once all league fixtures conclude.
 */
export const buildNextRoundFromCompletedMatches = (params: {
  tournament: Tournament;
  category: TournamentCategory;
  currentRoundIndex: number;
  allTournamentMatches: CarromMatch[];
  publisherUid?: string;
}): {
  alreadyExists?: boolean;
  champion?: AdvancingPlayer;
  nextRoundIndex?: number;
  nextRoundLabel?: string;
  matches: CarromMatch[];
  notifications: NotificationItem[];
} | null => {
  const { tournament, category, currentRoundIndex, allTournamentMatches, publisherUid } = params;

  const categoryMatches = allTournamentMatches.filter(
    (m) => m.tournamentId === tournament.id && m.category === category
  );

  // Round Robin League handling: no knockout generation, wait for all league matches to finish and crown top scorer
  const isLeagueDraw =
    categoryMatches.some((m) => m.roundName?.startsWith('League Round')) ||
    tournament.format === 'round_robin' ||
    tournament.format === 'league';

  if (isLeagueDraw) {
    if (categoryMatches.length === 0) return null;
    const allLeagueDone = categoryMatches.every(
      (m) => m.status === 'completed' && (m.winnerId || m.winnerName)
    );
    if (!allLeagueDone) return null;

    const standings = new Map<
      string,
      { player: AdvancingPlayer; wins: number; pointDiff: number; pointsFor: number }
    >();
    for (const m of categoryMatches) {
      const winnerIsA =
        m.winnerId === m.playerAId ||
        (!!m.winnerName && m.winnerName.trim().toLowerCase() === m.playerAName.trim().toLowerCase());

      const ensure = (uid: string, displayName: string, club?: string, photoURL?: string) => {
        if (!standings.has(uid)) {
          standings.set(uid, {
            player: { uid, displayName, club, photoURL },
            wins: 0,
            pointDiff: 0,
            pointsFor: 0
          });
        }
        return standings.get(uid)!;
      };

      const entryA = ensure(m.playerAId, m.playerAName, m.playerAClub, m.playerAPhoto);
      const entryB = ensure(m.playerBId, m.playerBName, m.playerBClub, m.playerBPhoto);

      entryA.pointsFor += m.scoreA;
      entryA.pointDiff += m.scoreA - m.scoreB;
      entryB.pointsFor += m.scoreB;
      entryB.pointDiff += m.scoreB - m.scoreA;
      if (winnerIsA) entryA.wins += 1;
      else entryB.wins += 1;
    }

    const sorted = Array.from(standings.values()).sort(
      (a, b) => b.wins - a.wins || b.pointDiff - a.pointDiff || b.pointsFor - a.pointsFor
    );
    if (sorted.length === 0) return null;

    const champion = sorted[0].player;
    const nowTs = Date.now();
    const championNotifs: NotificationItem[] = [
      {
        id: `notif-champ-all-${nowTs}`,
        userId: 'all',
        title: `League Champion Crowned: ${tournament.name}`,
        message: `${champion.displayName} finished #1 in the ${category} Round Robin standings (${sorted[0].wins} wins)!`,
        type: 'tournament',
        link: tournament.id,
        isRead: false,
        createdAt: new Date().toISOString()
      }
    ];
    if (champion.uid && !champion.uid.startsWith('bye-')) {
      championNotifs.push({
        id: `notif-champ-win-${nowTs}`,
        userId: champion.uid,
        title: 'Congratulations League Champion!',
        message: `You topped the ${category} standings at ${tournament.name}!`,
        type: 'match',
        link: tournament.id,
        isRead: false,
        createdAt: new Date().toISOString()
      });
    }

    return {
      champion,
      matches: [],
      notifications: championNotifs
    };
  }

  const roundMatches = categoryMatches
    .filter((m) => m.roundIndex === currentRoundIndex)
    .sort((a, b) => a.matchNumber - b.matchNumber);

  if (roundMatches.length === 0) return null;

  // Every match in this round must be completed with a winner
  const allCompleted = roundMatches.every(
    (m) => m.status === 'completed' && (m.winnerId || m.winnerName)
  );
  if (!allCompleted) return null;

  // Extract advancing winners in bracket order
  const winners: AdvancingPlayer[] = roundMatches.map((m) => {
    const isWinnerA =
      m.winnerId === m.playerAId ||
      (!!m.winnerName && m.winnerName.trim().toLowerCase() === m.playerAName.trim().toLowerCase()) ||
      (!m.winnerId && m.scoreA >= m.scoreB);

    if (isWinnerA) {
      return {
        uid: m.playerAId,
        displayName: m.playerAName,
        club: m.playerAClub,
        photoURL: m.playerAPhoto
      };
    }
    return {
      uid: m.playerBId,
      displayName: m.playerBName,
      club: m.playerBClub,
      photoURL: m.playerBPhoto
    };
  });

  // If this was the Grand Final (or single remaining winner), tournament category has a Champion!
  if (winners.length === 1) {
    const champion = winners[0];
    const nowTs = Date.now();
    const championNotifs: NotificationItem[] = [
      {
        id: `notif-champ-all-${nowTs}`,
        userId: 'all',
        title: `Champion Crowned: ${tournament.name}`,
        message: `${champion.displayName} won the ${category} Grand Final in ${tournament.name}!`,
        type: 'tournament',
        link: tournament.id,
        isRead: false,
        createdAt: new Date().toISOString()
      }
    ];
    if (champion.uid && !champion.uid.startsWith('bye-')) {
      championNotifs.push({
        id: `notif-champ-win-${nowTs}`,
        userId: champion.uid,
        title: 'Congratulations Champion!',
        message: `You won the ${category} title at ${tournament.name}!`,
        type: 'match',
        link: tournament.id,
        isRead: false,
        createdAt: new Date().toISOString()
      });
    }
    return {
      champion,
      matches: [],
      notifications: championNotifs
    };
  }

  const nextDrawSize = nextPowerOfTwo(winners.length);
  const { roundIndex: computedNextIndex } = getRoundMetaForDrawSize(nextDrawSize, 1);
  const nextRoundIndex = Math.max(currentRoundIndex + 1, computedNextIndex);

  // Check if next round matches already exist
  const existingNext = categoryMatches.filter((m) => m.roundIndex === nextRoundIndex);
  if (existingNext.length > 0) {
    return {
      alreadyExists: true,
      nextRoundIndex,
      nextRoundLabel: getRoundLabelByIndex(nextRoundIndex),
      matches: [],
      notifications: []
    };
  }

  const nowTs = Date.now();
  const nextMatches: CarromMatch[] = [];
  const notifications: NotificationItem[] = [];
  const notifiedPlayerIds = new Set<string>();

  // Pair winners sequentially (Winner M1 vs Winner M2, Winner M3 vs Winner M4, ...)
  for (let i = 0; i < winners.length; i += 2) {
    const playerA = winners[i];
    const playerB: AdvancingPlayer =
      i + 1 < winners.length
        ? winners[i + 1]
        : {
            uid: `bye-next-${nowTs}-${i}`,
            displayName: 'BYE (Auto Advance)',
            club: 'Tournament Bye'
          };

    const isByeB = playerB.uid.startsWith('bye-');
    const matchNum = nextMatches.length + 1;
    const { roundName } = getRoundMetaForDrawSize(nextDrawSize, matchNum);
    const startTime = new Date(nowTs + matchNum * 30 * 60 * 1000);
    const timeLabel = formatMatchDateTime(startTime.toISOString());

    nextMatches.push({
      id: `match-${tournament.id}-r${nextRoundIndex}-${nowTs}-${matchNum}`,
      tournamentId: tournament.id,
      tournamentName: tournament.name,
      category,
      roundName,
      roundIndex: nextRoundIndex,
      matchNumber: matchNum,
      boardNumber: matchNum,
      playerAId: playerA.uid,
      playerAName: playerA.displayName,
      ...(playerA.photoURL ? { playerAPhoto: playerA.photoURL } : {}),
      playerAClub: playerA.club || tournament.city || 'Club',
      playerBId: playerB.uid,
      playerBName: playerB.displayName,
      ...(playerB.photoURL ? { playerBPhoto: playerB.photoURL } : {}),
      playerBClub: playerB.club || tournament.city || 'Club',
      refereeId: 'referee-1',
      refereeName: 'Sunil Deshmukh (Chief Umpire)',
      status: isByeB ? 'completed' : 'scheduled',
      scoreA: isByeB ? 25 : 0,
      scoreB: 0,
      boardsWonA: isByeB ? 2 : 0,
      boardsWonB: 0,
      ...(isByeB
        ? {
            winnerId: playerA.uid,
            winnerName: playerA.displayName,
            completedAt: new Date().toISOString(),
            refereeNotes: 'Automatic BYE advancement'
          }
        : {}),
      currentBoard: 1,
      maxBoards: 3,
      targetPoints: 25,
      rulebookId: tournament.rulebookVersion || 'icf-laws-2024',
      scheduledTime: startTime.toISOString(),
      createdAt: new Date().toISOString()
    });

    if (!playerA.uid.startsWith('bye-')) {
      notifiedPlayerIds.add(playerA.uid);
      notifications.push({
        id: `notif-adv-${nowTs}-a-${matchNum}`,
        userId: playerA.uid,
        title: `Next Round Fixture: ${roundName}`,
        message: isByeB
          ? `${playerA.displayName}, you receive a BYE in ${roundName} of ${tournament.name} (${category}).`
          : `${playerA.displayName}, you play ${playerB.displayName} on Board #${matchNum} in ${roundName} (${tournament.name} · ${category}) at ${timeLabel}.`,
        type: 'match',
        link: tournament.id,
        isRead: false,
        createdAt: new Date().toISOString()
      });
    }

    if (!isByeB && !playerB.uid.startsWith('bye-')) {
      notifiedPlayerIds.add(playerB.uid);
      notifications.push({
        id: `notif-adv-${nowTs}-b-${matchNum}`,
        userId: playerB.uid,
        title: `Next Round Fixture: ${roundName}`,
        message: `${playerB.displayName}, you play ${playerA.displayName} on Board #${matchNum} in ${roundName} (${tournament.name} · ${category}) at ${timeLabel}.`,
        type: 'match',
        link: tournament.id,
        isRead: false,
        createdAt: new Date().toISOString()
      });
    }
  }

  const nextRoundLabel = getRoundLabelByIndex(nextRoundIndex);
  const playerListSummary = winners.slice(0, 4).map((w) => w.displayName).join(', ');

  notifications.unshift({
    id: `notif-next-all-${nowTs}`,
    userId: 'all',
    title: `${nextRoundLabel} Published: ${tournament.name}`,
    message: `${nextMatches.length} ${category} ${nextRoundLabel} fixture${nextMatches.length === 1 ? '' : 's'} generated automatically (${playerListSummary}${winners.length > 4 ? ` +${winners.length - 4} more` : ''}).`,
    type: 'tournament',
    link: tournament.id,
    isRead: false,
    createdAt: new Date().toISOString()
  });

  if (publisherUid && !notifiedPlayerIds.has(publisherUid)) {
    notifications.push({
      id: `notif-next-org-${nowTs}`,
      userId: publisherUid,
      title: `${nextRoundLabel} Fixtures Auto-Generated`,
      message: `Generated ${nextMatches.length} ${category} ${nextRoundLabel} match${nextMatches.length === 1 ? '' : 'es'} and notified ${notifiedPlayerIds.size} advancing player${notifiedPlayerIds.size === 1 ? '' : 's'}.`,
      type: 'tournament',
      link: tournament.id,
      isRead: false,
      createdAt: new Date().toISOString()
    });
  }

  return {
    nextRoundIndex,
    nextRoundLabel,
    matches: nextMatches,
    notifications
  };
};
