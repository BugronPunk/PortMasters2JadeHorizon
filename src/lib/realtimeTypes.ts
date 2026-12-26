// PortMasters 2: Jade Horizon: shared realtime event & board payload types
// Imported by both the Socket.IO server (src/server/realtime.ts) and the
// client realtime layer / React hooks (without pulling socket.io-client
// into Node server code).
import type { PublicUser } from "./publicUser";
import type { VoyageOutcome } from "./game/types";
import type { AgeId } from "./game/ages";

export type { VentureOutcome, VentureSettlement } from "./game/convoy";

export type OnlineUser = PublicUser & { roomId: string | null };

export type GameStatusUpdate = {
  roomId: string;
  saveRevision?: number;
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
  // Effective Captain Origin for a Horizon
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
  xpGained: number;
  // Whether this captain's Renown included the
  // shared origin rally bonus.
  houseRally?: boolean;
  // A Triumph adds Reputation only to the Renown calculation, before
  // the tier, Seal, Ensign and Rally multipliers.
  fleetTriumphBonus?: number;
  fleetEnsignPercent?: number;
  // Flat bonus Renown included from Age
  // of the Lender backings, if any.
  ageRenownBonus?: number;
  leveledUp: boolean;
  brokersFavorUnlocked: boolean;
  // Newly earned Captain's Merit IDs for this voyage (full list lives on CaptainLegacySummary.meritIds).
  newMerits: string[];
};

export type VoyageStamp = { roomId: string; voyageEpoch: number };
export type RoundStamp = VoyageStamp & { round: number };

export function inVoyage(
  event: VoyageStamp,
  roomId: string,
  epoch: number,
): boolean {
  return event.roomId === roomId && event.voyageEpoch === epoch;
}

export function inRound(
  event: RoundStamp,
  roomId: string,
  epoch: number,
  round: number,
): boolean {
  return inVoyage(event, roomId, epoch) && event.round === round;
}

export type VoyageCompleteEvent = VoyageStamp & {
  restored?: boolean;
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

export type LoanReceipt<T> = T & VoyageStamp;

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
  age: AgeId;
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

type VentureContributor = {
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
