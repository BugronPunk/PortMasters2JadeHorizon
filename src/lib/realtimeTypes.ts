// =====================================================================
// PortMasters 2: Jade Horizon: shared realtime event & board payload types
// Imported by both the Socket.IO server (src/server/realtime.ts) and the
// client realtime layer / React hooks (without pulling socket.io-client
// into Node server code).
// =====================================================================
import type { PublicUser } from "./publicUser";
import type { VoyageOutcome } from "./game/types";

export type { VentureOutcome, VentureSettlement } from "./game/convoy";

export type OnlineUser = PublicUser & { roomId: string | null };

export type GameStatusUpdate = {
  roomId: string;
  user: PublicUser;
  round: number;
  phase: number | string;
  phaseLabel: string;
  gold: number;
  reputation: number;
  shipLevel: number;
  gameOver: boolean;
  // Null while sailing or from older clients; outcomeOf() derives fallback when absent.
  outcome?: VoyageOutcome | null;
  // [MANIFEST 09: House Rally] Effective Captain Origin for a Horizon
  // voyage (the Free Trader when not chosen yet), null outside Horizon.
  origin?: string | null;
  at: number;
};

// Server status cache aliases the same shape, requiring outcome explicitly.
export type CaptainStatus = Omit<GameStatusUpdate, "outcome"> & {
  outcome: VoyageOutcome | null;
};

// One row per captain seated in the room when its voyage concluded, sorted by
// Reputation descending. Renown fields reflect CaptainLegacy *after* XP.
export type VoyageStanding = {
  userId: string;
  displayName: string;
  avatarHue: number;
  reputation: number;
  gold: number;
  crowned: boolean;
  bankrupt: boolean;
  renownLevel: number;
  renownTitle: string;
  xpGained: number;
  // [MANIFEST 09: House Rally] Whether this captain's Renown included the
  // shared origin rally bonus.
  houseRally?: boolean;
  // [MANIFEST 10: Ages of the Ledger] Flat bonus Renown included from Age
  // of the Lender backings, if any.
  ageRenownBonus?: number;
  leveledUp: boolean;
  brokersFavorUnlocked: boolean;
  // Newly earned Captain's Merit IDs for this voyage (full list lives on CaptainLegacySummary.meritIds).
  newMerits: string[];
};

export type VoyageCompleteEvent = {
  roomId: string;
  winnerId: string | null;
  standings: VoyageStanding[];
};

export type BarterOffer = {
  id: string;
  fromUserId: string;
  fromName: string;
  offerItem: string;
  offerAmount: number;
  requestItem: string;
  requestAmount: number;
  // Present only on direct offers (private between poster and named target).
  targetUserId?: string;
  targetName?: string;
};

export type AidRequest = {
  id: string;
  fromUserId: string;
  fromName: string;
  amount: number;
  round: number;
};

export type GrantedLoan = {
  requestId: string;
  borrowerId: string;
  borrowerName: string;
  helperId: string;
  helperName: string;
  amount: number;
  round: number;
};

export type RepaidLoan = {
  debtId: string;
  amount: number;
  fromUserId: string;
  fromName: string;
};

export type RedirectedLoanClosed = {
  debtId: string;
  redirectedToName: string;
};

export type OutstandingLoan = {
  debtId: string;
  borrowerId: string;
  borrowerName: string;
  lenderId: string;
  lenderName: string;
  amount: number;
  round: number;
  backerId?: string;
  backerName?: string;
  backedAmount?: number;
  redirectToUserId?: string;
  redirectToName?: string;
};

export type BackingResolved = {
  debtId: string;
  refundAmount: number;
  calledAmount: number;
};

export type BackingCovered = {
  debtId: string;
  amount: number;
  backerName: string;
  borrowerName: string;
};

export type VentureContributor = {
  userId: string;
  name: string;
  amount: number;
};

export type ConvoyVentureSummary = {
  id: string;
  posterId: string;
  posterName: string;
  targetGold: number;
  deadlineRound: number;
  payoutMultiplier: number;
  status: string;
  total: number;
  contributions: VentureContributor[];
};
