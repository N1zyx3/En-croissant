export type SplitPgnGame = {
    pgn: string;
    headers: Record<string, string>;
};

const HEADER_PATTERN = /^\[(\w+)\s+"([^"]*)"\]$/gm;
const EVENT_HEADER_PATTERN = /^\[Event\s+"/gm;

export function parsePgnHeaders(pgn: string): Record<string, string> {
    const headers: Record<string, string> = {};
    for (const match of pgn.matchAll(HEADER_PATTERN)) {
        headers[match[1]] = match[2];
    }
    return headers;
}

/**
 * Splits a multi-game PGN into individual games. Lichess broadcast round
 * exports contain several games concatenated together, each starting with
 * an `[Event ...]` header.
 */
export function splitPgnGames(pgn: string): SplitPgnGame[] {
    const normalized = pgn
        .replace(/^\uFEFF/, "")
        .replace(/\r\n/g, "\n")
        .trim();
    if (!normalized) {
        return [];
    }

    const starts = Array.from(normalized.matchAll(EVENT_HEADER_PATTERN))
        .map((match) => match.index)
        .filter((index): index is number => index !== undefined);

    if (starts.length === 0) {
        return [{ pgn: normalized, headers: parsePgnHeaders(normalized) }];
    }

    return starts.map((start, index) => {
        const end = starts[index + 1] ?? normalized.length;
        const gamePgn = normalized.slice(start, end).trim();
        return { pgn: gamePgn, headers: parsePgnHeaders(gamePgn) };
    });
}

export function getGameTitle(headers: Record<string, string>) {
    const white = headers.White || "?";
    const black = headers.Black || "?";
    return `${white} - ${black}`;
}
