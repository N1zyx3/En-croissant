import type { Color } from "chessops";
import type { BestMoves, ScoreValue } from "@/bindings";
import type { MoveQuality } from "./moveIcons";
import { getWinChance, normalizeScore } from "./score";

/**
 * Move-quality classifier.
 *
 * The expected-points-loss boundaries follow Chess.com's Classification V2
 * table (also used by the existing 5/10/20 win-chance cutoffs in `score.ts`):
 *
 * | Quality     | Expected points lost |
 * | ----------- | -------------------- |
 * | best        | 0.00                 |
 * | excellent   | 0.00 - 0.02          |
 * | correct     | 0.02 - 0.05          |
 * | inaccuracy  | 0.05 - 0.10          |
 * | mistake     | 0.10 - 0.20          |
 * | blunder     | 0.20 - 1.00          |
 *
 * `brilliant`, `great`, `miss` and `missed-win` use rules beyond the losses:
 * - brilliant: a sound piece sacrifice that is best or nearly best;
 * - great: the engine's top move when every alternative is clearly worse;
 * - missed-win: a clearly winning position is thrown away;
 * - miss: a winning position is thrown away without it being clearly winning.
 *
 * `book` is assigned by the caller from the opening book.
 */
const EXCELLENT_MAX_LOSS = 0.02;
const CORRECT_MAX_LOSS = 0.05;
const INACCURACY_MAX_LOSS = 0.1;
const MISTAKE_MAX_LOSS = 0.2;

/** Roughly +3 pawns of expected score: a practically winning position. */
const WINNING_EXPECTED_POINTS = 0.75;
/** Roughly +7.5 pawns or a forced mate: a clearly winning position. */
const CLEARLY_WINNING_EXPECTED_POINTS = 0.9;
/** The second-best move must lose at least this much to make a move critical. */
const CRITICAL_SECOND_MOVE_LOSS = 0.1;
/** A brilliant move may not already be completely winning before it is played. */
const BRILLIANT_MAX_PREVIOUS_POINTS = 0.9;
/** A brilliant move must not leave the player in a bad position. */
const BRILLIANT_MIN_CURRENT_POINTS = 0.5;

export interface MoveQualityInput {
    /** Engine score of the position before the move, from the mover's view. */
    previousScore: ScoreValue | null;
    /** Engine score of the position after the move, from the mover's view. */
    currentScore: ScoreValue;
    /** Colour of the player who made the move. */
    color: Color;
    /** MultiPV lines of the position before the move. */
    previousMoves?: readonly BestMoves[];
    /** SAN of the move that was played. */
    move?: string | null;
    /** Whether the engine considers the move a sacrifice. */
    isSacrifice?: boolean;
    /** Whether the resulting position is part of the opening book. */
    isBook?: boolean;
    /** Whether the resulting position is checkmate. */
    isCheckmate?: boolean;
    /** Whether the move is a promotion. */
    isPromotion?: boolean;
}

function expectedPoints(score: ScoreValue | null | undefined, color: Color): number {
    if (!score) return 0.5;
    return getWinChance(normalizeScore(score, color)) / 100;
}

function expectedPointsLoss(
    previous: ScoreValue | null,
    current: ScoreValue,
    color: Color,
): number {
    return Math.max(0, expectedPoints(previous, color) - expectedPoints(current, color));
}

/** The expected points lost by preferring the best move over the second best. */
function secondBestLoss(previousMoves: readonly BestMoves[], color: Color): number | null {
    if (previousMoves.length < 2) return null;
    return expectedPointsLoss(previousMoves[0].score.value, previousMoves[1].score.value, color);
}

export function isCriticalMove(
    previousMoves: readonly BestMoves[],
    color: Color,
    move?: string | null,
): boolean {
    if (!move || previousMoves.length === 0) return false;
    if (previousMoves[0].sanMoves[0] !== move) return false;
    const loss = secondBestLoss(previousMoves, color);
    return loss !== null && loss >= CRITICAL_SECOND_MOVE_LOSS;
}

export function getMoveQuality(input: MoveQualityInput): MoveQuality | undefined {
    const {
        previousScore,
        currentScore,
        color,
        previousMoves = [],
        move,
        isSacrifice = false,
        isBook = false,
        isCheckmate = false,
        isPromotion = false,
    } = input;

    if (isBook) return "book";
    if (isCheckmate) return "best";
    if (!previousScore) return undefined;

    const previousPoints = expectedPoints(previousScore, color);
    const currentPoints = expectedPoints(currentScore, color);
    const pointLoss = Math.max(0, previousPoints - currentPoints);
    const topMovePlayed =
        !!move && previousMoves.length > 0 && previousMoves[0].sanMoves[0] === move;

    // A winning position was thrown away. Losing a clearly winning position is
    // a missed win; losing a smaller but still winning edge is a miss.
    if (
        previousPoints >= WINNING_EXPECTED_POINTS &&
        currentPoints < WINNING_EXPECTED_POINTS &&
        pointLoss >= INACCURACY_MAX_LOSS
    ) {
        return previousPoints >= CLEARLY_WINNING_EXPECTED_POINTS ? "missed-win" : "miss";
    }

    // Brilliant: a sound sacrifice that is best or nearly best, does not come
    // from an already completely winning position and does not leave a bad one.
    if (
        isSacrifice &&
        !isPromotion &&
        pointLoss < CORRECT_MAX_LOSS &&
        previousPoints < BRILLIANT_MAX_PREVIOUS_POINTS &&
        currentPoints >= BRILLIANT_MIN_CURRENT_POINTS
    ) {
        return "brilliant";
    }

    if (topMovePlayed) {
        return isCriticalMove(previousMoves, color, move) ? "great" : "best";
    }

    if (pointLoss < EXCELLENT_MAX_LOSS) return "excellent";
    if (pointLoss < CORRECT_MAX_LOSS) return "correct";
    if (pointLoss < INACCURACY_MAX_LOSS) return "inaccuracy";
    if (pointLoss < MISTAKE_MAX_LOSS) return "mistake";
    return "blunder";
}
