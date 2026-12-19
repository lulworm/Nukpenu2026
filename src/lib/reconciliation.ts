export type ReconciliationInput = {
  ballotsReceived: number;
  unusedBallots: number;
  candidateVotes: number;
  rejectedBallots: number;
  delegateCount: number;
  votedCount: number;
};

export type ReconciliationResult = {
  ballotsInBox: number;
  ballotsBalanceOk: boolean;
  officeBalanceOk: boolean;
  overVoting: boolean;
  materialsShortfall: boolean;
  messages: string[];
};

/** Ballots received must equal unused + ballots in the box. */
export function reconcileCentre(input: {
  ballotsReceived: number;
  unusedBallots: number;
  ballotsInBox: number;
}): { ok: boolean; message?: string } {
  const expected = input.unusedBallots + input.ballotsInBox;
  if (expected !== input.ballotsReceived) {
    return {
      ok: false,
      message: `Ballots do not balance: received ${input.ballotsReceived}, unused ${input.unusedBallots} + in box ${input.ballotsInBox} = ${expected}`,
    };
  }
  return { ok: true };
}

/** Candidate votes + rejected cannot exceed ballots in the box for a position. */
export function reconcileOffice(input: {
  ballotsInBox: number;
  candidateVotes: number;
  rejectedBallots: number;
}): { ok: boolean; message?: string } {
  const total = input.candidateVotes + input.rejectedBallots;
  if (total > input.ballotsInBox) {
    return {
      ok: false,
      message: `Position total ${total} exceeds ballots in box ${input.ballotsInBox}`,
    };
  }
  return { ok: true };
}

export function isOverVoting(votedCount: number, delegateCount: number): boolean {
  return votedCount > delegateCount;
}

/** Default unused stack: ballots received minus day turnout taps. */
export function suggestedUnusedBallots(
  ballotsReceived: number,
  votedCount: number,
): number {
  const received = Math.max(0, Math.floor(ballotsReceived));
  const voted = Math.max(0, Math.floor(votedCount));
  return Math.max(0, received - voted);
}

export function hasMaterialsShortfall(
  ballotsToCentre: number,
  delegateCount: number,
): boolean {
  return ballotsToCentre < delegateCount;
}

export function fullReconciliation(input: ReconciliationInput): ReconciliationResult {
  const ballotsInBox = Math.max(
    0,
    input.ballotsReceived - input.unusedBallots,
  );
  const messages: string[] = [];

  const balance = reconcileCentre({
    ballotsReceived: input.ballotsReceived,
    unusedBallots: input.unusedBallots,
    ballotsInBox,
  });
  if (!balance.ok && balance.message) messages.push(balance.message);

  // candidateVotes here is treated as one position's total (not a sum of all offices).
  const office = reconcileOffice({
    ballotsInBox,
    candidateVotes: input.candidateVotes,
    rejectedBallots: input.rejectedBallots,
  });
  if (!office.ok && office.message) messages.push(office.message);

  const overVoting = isOverVoting(input.votedCount, input.delegateCount);
  if (overVoting) {
    messages.push(
      `Votes exceeded: ${input.votedCount} voted against ${input.delegateCount} delegates`,
    );
  }

  return {
    ballotsInBox,
    ballotsBalanceOk: balance.ok,
    officeBalanceOk: office.ok,
    overVoting,
    materialsShortfall: false,
    messages,
  };
}

export function turnoutFromEvents(
  events: { kind: string }[],
): { male: number; female: number; spoilt: number; voted: number } {
  let male = 0;
  let female = 0;
  let spoilt = 0;
  for (const e of events) {
    switch (e.kind) {
      case "male":
        male += 1;
        break;
      case "female":
        female += 1;
        break;
      case "spoilt":
        spoilt += 1;
        break;
      case "undo_male":
        male -= 1;
        break;
      case "undo_female":
        female -= 1;
        break;
      case "undo_spoilt":
        spoilt -= 1;
        break;
    }
  }
  return {
    male: Math.max(0, male),
    female: Math.max(0, female),
    spoilt: Math.max(0, spoilt),
    voted: Math.max(0, male) + Math.max(0, female),
  };
}
