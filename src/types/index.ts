export type UserRole = 'player' | 'organiser' | 'referee' | 'club' | 'superadmin';

export type TournamentClassification = 'official_sanctioned' | 'rules_based' | 'recreational';

export type TournamentFormat = 'single_elimination' | 'double_elimination' | 'round_robin' | 'league' | 'group_knockout';

export type TournamentCategory =
  | "Men's Singles"
  | "Women's Singles"
  | "Men's Doubles"
  | "Women's Doubles"
  | "Mixed Doubles"
  | "Junior Singles"
  | "Junior Doubles"
  | "Team Championship"
  | "Open Category";

export type MatchStatus = 'scheduled' | 'live' | 'completed' | 'disputed';

export interface PlayerStats {
  tournamentsPlayed: number;
  matchesWon: number;
  matchesLost: number;
  winRate: number;
  whiteSlams: number; // Complete board finished in 1 turn by White
  blackSlams: number; // Complete board finished in 1 turn by Black
  points: number;
  currentRank: number;
  tier: 'national' | 'state' | 'district' | 'local';
  titlesWon: number;
  runnerUp: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  phone?: string;
  city?: string;
  district?: string;
  state?: string;
  club?: string;
  association?: string;
  isVerified?: boolean;
  licenseNumber?: string; // For referees and official clubs
  feePerDay?: number; // Umpire officiating fee per day in INR
  umpireGrade?: string;
  umpireBio?: string;
  createdAt: string;
  stats?: PlayerStats;
  followedPlayers?: string[];
  isAvailable?: boolean;
  availableFrom?: string;
  availableUntil?: string;
  availableTimeSlot?: string;
  availabilityNote?: string;
  availabilityVenue?: string;
  availabilityGamePreference?: 'Singles' | 'Doubles' | 'Any';
  availabilityUpdatedAt?: string;
}

export interface PlayerAvailability {
  isAvailable: boolean;
  availableFrom?: string;
  availableUntil?: string;
  availableTimeSlot?: string;
  availabilityNote?: string;
  availabilityVenue?: string;
  availabilityGamePreference?: 'Singles' | 'Doubles' | 'Any';
  availabilityUpdatedAt?: string;
}

export interface PrizeBreakdown {
  first: number;
  second: number;
  third?: number;
  trophy: boolean;
  certificates: boolean;
}

export interface Tournament {
  id: string;
  name: string;
  description: string;
  posterUrl: string;
  venue: string;
  city: string;
  state: string;
  startDate: string;
  endDate: string;
  registrationDeadline: string;
  organiserId: string;
  organiserName: string;
  contactPhone: string;
  entryFee: number;
  prizePool: number;
  prizeBreakdown: PrizeBreakdown;
  maxCapacity: number;
  registeredCount: number;
  categories: TournamentCategory[];
  format: TournamentFormat;
  rulebookVersion: string;
  classification: TournamentClassification;
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  cancellationReason?: string;
  cancelledAt?: string;
  winnerId?: string;
  winnerName?: string;
  createdAt: string;
}

export interface TournamentRegistration {
  id: string;
  tournamentId: string;
  tournamentName: string;
  playerId: string;
  playerName: string;
  playerPhoto?: string;
  playerState?: string;
  category: TournamentCategory;
  partnerName?: string;
  status: 'pending' | 'approved' | 'rejected';
  paymentStatus: 'pending' | 'completed';
  paymentRef?: string;
  checkedIn?: boolean;
  checkedInAt?: string;
  createdAt: string;
}

export interface CarromMatch {
  id: string;
  tournamentId: string;
  tournamentName: string;
  category: TournamentCategory;
  roundName: string;
  roundIndex: number; // 1 for R16, 2 for QF, 3 for SF, 4 for Final
  matchNumber: number;
  boardNumber: number;
  playerAId: string;
  playerAName: string;
  playerAPhoto?: string;
  playerAClub?: string;
  playerBId: string;
  playerBName: string;
  playerBPhoto?: string;
  playerBClub?: string;
  refereeId?: string;
  refereeName?: string;
  status: MatchStatus;
  scoreA: number;
  scoreB: number;
  boardsWonA: number;
  boardsWonB: number;
  winnerId?: string;
  winnerName?: string;
  currentBoard: number;
  maxBoards: number;
  targetPoints: number; // Usually 25 or 29
  rulebookId: string;
  refereeNotes?: string;
  isWalkover?: boolean;
  walkoverReason?: string;
  scheduledTime: string;
  completedAt?: string;
  createdAt: string;
  currentBreak?: 'playerA' | 'playerB';
}

export interface ScoringAction {
  id: string;
  timestamp: string;
  playerId: string;
  playerName: string;
  actionType:
    | 'pocket_white'
    | 'pocket_black'
    | 'pocket_queen'
    | 'pocket_cover'
    | 'pocket_striker' // Due foul
    | 'foul_technical'
    | 'turn_passed'
    | 'board_win';
  pointsDelta: number;
  description: string;
}

export interface BoardEvent {
  id: string;
  matchId: string;
  boardNumber: number;
  breakPlayerId: string;
  currentTurnPlayerId: string;
  whiteRemaining: number; // starts at 9
  blackRemaining: number; // starts at 9
  queenPocketed: boolean; // 1 Queen
  queenCovered: boolean;
  queenClaimedBy: string | null;
  duesA: number; // Carrommen owed to center circle due to striker/foul
  duesB: number;
  foulsA: number;
  foulsB: number;
  boardWinnerId: string | null;
  pointsAwarded: number;
  status: 'in_progress' | 'completed';
  history: ScoringAction[];
  updatedAt: string;
}

export interface RuleLaw {
  number: string;
  title: string;
  text: string;
  penalty?: string;
}

export interface RuleSection {
  id: string;
  number: string;
  heading: string;
  laws: RuleLaw[];
}

export interface Rulebook {
  id: string;
  code: string;
  title: string;
  version: string;
  organization: 'ICF' | 'AICF' | 'State' | 'Recreational';
  classification: TournamentClassification;
  isOfficial: boolean;
  effectiveYear: number;
  summary: string;
  sections: RuleSection[];
  updatedAt: string;
}

export interface RankingRecord {
  id: string;
  playerId: string;
  playerName: string;
  playerPhoto: string;
  state: string;
  district: string;
  club: string;
  points: number;
  tournamentsPlayed: number;
  matchesWon: number;
  matchesLost: number;
  winRate: number;
  titlesWon: number;
  tier: 'national' | 'state' | 'district' | 'local';
  rank: number;
  isVerified: boolean;
  whiteSlams: number;
  blackSlams: number;
  isAvailable?: boolean;
  availableFrom?: string;
  availableUntil?: string;
  availableTimeSlot?: string;
  availabilityNote?: string;
  availabilityVenue?: string;
  availabilityGamePreference?: 'Singles' | 'Doubles' | 'Any';
  availabilityUpdatedAt?: string;
}

export interface DisputeReport {
  id: string;
  matchId: string;
  tournamentId: string;
  tournamentName: string;
  reportedBy: string;
  reportedByName: string;
  category: 'foul_call' | 'score_error' | 'unsporting_conduct' | 'equipment' | 'other';
  description: string;
  status: 'pending' | 'resolved' | 'dismissed';
  resolution?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'match' | 'tournament' | 'system' | 'registration';
  link?: string;
  isRead: boolean;
  createdAt: string;
}

export interface UmpirePublicProfile {
  id: string;
  displayName: string;
  grade: string;
  licenseNumber: string;
  city: string;
  state: string;
  feePerDay: number;
  matchesOfficiated: number;
  isAvailable: boolean;
  bio?: string;
  updatedAt: string;
}

export interface UmpireReview {
  id: string;
  umpireId: string;
  umpireName: string;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: UserRole;
  tournamentName?: string;
  rating: number; // 1 to 5
  ruleAccuracy?: number; // 1 to 5
  fairness?: number; // 1 to 5
  punctuality?: number; // 1 to 5
  comment: string;
  createdAt: string;
}
