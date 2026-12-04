import type { Annotation } from "./annotation";

/**
 * Move-quality icons used by the analysis board.
 *
 * The image assets live in `public/moves` and are shared by the board
 * annotation hint, the annotation panel and the game report.
 *
 * Qualities are split into two groups:
 * - `summary`: evaluated moves that are both shown on the board and counted in
 *   the post-game summary;
 * - `board-only`: moves that may appear on the board but are never listed in the
 *   summary.
 */
export type SummaryMoveQuality =
    | "brilliant"
    | "great"
    | "best"
    | "excellent"
    | "mistake"
    | "miss"
    | "missed-win"
    | "blunder";

export type BoardOnlyMoveQuality = "book" | "correct" | "inaccuracy";

export type MoveQuality = SummaryMoveQuality | BoardOnlyMoveQuality;

export type MoveQualityGroup = "summary" | "board-only";

/** Qualities listed in the post-game summary (and also shown on the board). */
export const SUMMARY_MOVE_QUALITIES: readonly SummaryMoveQuality[] = [
    "brilliant",
    "great",
    "best",
    "excellent",
    "mistake",
    "miss",
    "missed-win",
    "blunder",
];

/** Qualities that may appear on the board but are hidden from the summary. */
export const BOARD_ONLY_MOVE_QUALITIES: readonly BoardOnlyMoveQuality[] = [
    "book",
    "correct",
    "inaccuracy",
];

export const MOVE_QUALITY_GROUP: Record<MoveQuality, MoveQualityGroup> = {
    brilliant: "summary",
    great: "summary",
    best: "summary",
    excellent: "summary",
    mistake: "summary",
    miss: "summary",
    "missed-win": "summary",
    blunder: "summary",
    book: "board-only",
    correct: "board-only",
    inaccuracy: "board-only",
};

/**
 * All qualities ordered from highest to lowest priority.
 *
 * Summary qualities always outrank board-only ones, so when a move could be
 * labelled with both groups the summary label wins.
 */
export const MOVE_QUALITY_PRIORITY: readonly MoveQuality[] = [
    ...SUMMARY_MOVE_QUALITIES,
    ...BOARD_ONLY_MOVE_QUALITIES,
];

export function isSummaryMoveQuality(quality: MoveQuality): quality is SummaryMoveQuality {
    return MOVE_QUALITY_GROUP[quality] === "summary";
}

export function isBoardOnlyMoveQuality(quality: MoveQuality): quality is BoardOnlyMoveQuality {
    return MOVE_QUALITY_GROUP[quality] === "board-only";
}

export function getMoveQualityRank(quality: MoveQuality): number {
    return MOVE_QUALITY_PRIORITY.indexOf(quality);
}

/** Sort qualities so the highest-priority one comes first. */
export function compareMoveQualities(a: MoveQuality, b: MoveQuality): number {
    return getMoveQualityRank(a) - getMoveQualityRank(b);
}

/** Pick the highest-priority quality from a set of candidates. */
export function pickHighestPriorityMoveQuality(
    qualities: Iterable<MoveQuality>,
): MoveQuality | undefined {
    let best: MoveQuality | undefined;
    for (const quality of qualities) {
        if (best === undefined || compareMoveQualities(quality, best) < 0) {
            best = quality;
        }
    }
    return best;
}

export const MOVE_QUALITY_NAME: Record<MoveQuality, string> = {
    brilliant: "Brilliant",
    great: "Great",
    best: "Best",
    excellent: "Excellent",
    mistake: "Mistake",
    miss: "Miss",
    "missed-win": "Missed win",
    blunder: "Blunder",
    book: "Book",
    correct: "Correct",
    inaccuracy: "Inaccuracy",
};

/** i18n keys for the qualities that are listed in the game report. */
export const MOVE_QUALITY_TRANSLATION_KEY: Record<SummaryMoveQuality, string> = {
    brilliant: "Brilliant",
    great: "Great",
    best: "Best",
    excellent: "Excellent",
    mistake: "Mistake",
    miss: "Miss",
    "missed-win": "MissedWin",
    blunder: "Blunder",
};

export const MOVE_QUALITY_COLOR: Record<MoveQuality, string> = {
    brilliant: "teal",
    great: "great",
    best: "lime",
    excellent: "green",
    mistake: "orange",
    miss: "red",
    "missed-win": "red",
    blunder: "red",
    book: "gray",
    correct: "lime",
    inaccuracy: "yellow",
};

export const MOVE_QUALITY_ICON: Record<MoveQuality, string> = {
    brilliant: "/moves/move-brilliant.png",
    great: "/moves/move-great.png",
    best: "/moves/move-best.png",
    excellent: "/moves/move-excellent.png",
    mistake: "/moves/move-mistake.png",
    miss: "/moves/move-miss.png",
    "missed-win": "/moves/move-missed-win.png",
    blunder: "/moves/move-blunder.png",
    book: "/moves/move-book.png",
    correct: "/moves/move-correct.png",
    inaccuracy: "/moves/move-inaccuracy.png",
};

/**
 * Map the PGN/analysis annotations that have a matching quality icon.
 *
 * `‼` is kept as an alias for `great` because the annotation detector still
 * emits it. `!` is the "good" annotation, so it uses the excellent icon.
 */
export const ANNOTATION_MOVE_QUALITY: Partial<Record<Annotation, MoveQuality>> = {
    "!!": "brilliant",
    "‼": "great",
    "!": "excellent",
    "□": "best",
    "?": "mistake",
    "⊗": "miss",
    "??": "blunder",
    "?!": "inaccuracy",
};

export function getMoveQualityForAnnotation(annotation: Annotation): MoveQuality | undefined {
    return ANNOTATION_MOVE_QUALITY[annotation];
}

/**
 * The annotation glyph used when exporting a computed quality to PGN.
 *
 * Qualities without a standard NAG (`excellent`, `correct`, `missed-win`,
 * `book`) are left unannotated.
 */
export const MOVE_QUALITY_ANNOTATION: Partial<Record<MoveQuality, Annotation>> = {
    brilliant: "!!",
    great: "!",
    best: "□",
    mistake: "?",
    miss: "⊗",
    blunder: "??",
    inaccuracy: "?!",
};

export function getAnnotationForMoveQuality(quality: MoveQuality): Annotation | undefined {
    return MOVE_QUALITY_ANNOTATION[quality];
}
