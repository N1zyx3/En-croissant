import { fetch } from "@tauri-apps/plugin-http";
import { Chess } from "chessops";
import { parseFen } from "chessops/fen";
import { ChildNode, defaultGame, makePgn, type PgnNodeData } from "chessops/pgn";
import { makeSan } from "chessops/san";
import { z } from "zod";
import { makeClk } from "@/utils/chess";
import { decodeTCN } from "@/utils/chess.com/tcn";
import { apiHeaders } from "@/utils/http";

const liveGameSchema = z.object({
    game: z.object({
        id: z.union([z.number(), z.string()]).optional(),
        moveList: z.string().nullish(),
        pgnHeaders: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
        plyCount: z.number().nullish(),
        isFinished: z.boolean().nullish(),
        resultMessage: z.string().nullish(),
        moveTimestamps: z.string().nullish(),
    }),
    // Some payload variants expose the timestamps outside of `game`.
    moveTimestamps: z.string().nullish().optional(),
});

export type ChesscomGameType = "live" | "daily";

export type ChesscomLiveGame = {
    pgn: string;
    headers: Record<string, string>;
    isFinished: boolean;
    result: string;
    resultMessage?: string;
    plyCount: number;
    /** The endpoint the game was actually found on. */
    gameType: ChesscomGameType;
};

/**
 * Extracts the numeric game id from a Chess.com URL or a bare id.
 * Returns null when the input does not look like a game reference.
 */
export function parseChesscomGameId(input: string): string | null {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) return trimmed;

    const match = trimmed.match(/chess\.com\/(?:live\/game|game)\/(?:(?:live|daily)\/)?(\d+)/i);
    return match ? match[1] : null;
}

export function getChesscomGameType(input: string): ChesscomGameType {
    return /\/daily\//i.test(input) ? "daily" : "live";
}

export function buildChesscomPgn(
    headers: Record<string, string>,
    moveList: string,
    timestamps: number[],
): string {
    const pgnHeaders = new Map(
        Object.entries({
            ...headers,
            Result: headers.Result && headers.Result !== "" ? headers.Result : "*",
        }).map(([key, value]) => [key, String(value)]),
    );

    const game = defaultGame<PgnNodeData>(() => pgnHeaders);
    let chess = Chess.default();
    if (headers.FEN) {
        const setup = parseFen(headers.FEN);
        if (setup.isOk) {
            const position = Chess.fromSetup(setup.value);
            if (position.isOk) {
                chess = position.value;
            }
        }
    }

    let lastNode = game.moves;
    const moves = moveList.match(/.{1,2}/g) ?? [];
    for (const [index, code] of moves.entries()) {
        let move;
        try {
            move = decodeTCN(code);
        } catch {
            break;
        }
        if (!move || chess.isEnd()) break;

        const san = makeSan(chess, move);
        if (!san) break;
        chess.play(move);

        // Chess.com stores remaining time in tenths of a second.
        const tenths = timestamps[index];
        const comment =
            tenths !== undefined && Number.isFinite(tenths)
                ? `[%clk ${makeClk(Math.max(0, tenths) / 10)}]`
                : undefined;

        lastNode.children.push(
            new ChildNode({
                san,
                comments: comment ? [comment] : undefined,
            }),
        );
        lastNode = lastNode.children[0];
    }

    return makePgn(game);
}

function parseTimestamps(raw: string | null | undefined): number[] {
    if (!raw) return [];
    return raw
        .split(",")
        .map((value) => Number.parseFloat(value.trim()))
        .filter((value) => Number.isFinite(value));
}

async function fetchChesscomGame(
    gameId: string,
    gameType: ChesscomGameType,
): Promise<ChesscomLiveGame> {
    const response = await fetch(
        `https://www.chess.com/callback/${gameType}/game/${encodeURIComponent(gameId)}`,
        {
            headers: apiHeaders({ Accept: "application/json" }),
            method: "GET",
        },
    );

    if (!response.ok) {
        const error = new Error(`Chess.com request failed (${response.status}): game ${gameId}`);
        if (response.status === 404) {
            error.name = "ChesscomGameNotFound";
        }
        throw error;
    }

    const parsed = liveGameSchema.safeParse(await response.json());
    if (!parsed.success) {
        throw new Error(`Invalid Chess.com response for game ${gameId}`);
    }

    const data = parsed.data.game;
    const headers = Object.fromEntries(
        Object.entries(data.pgnHeaders).map(([key, value]) => [key, String(value)]),
    );

    const timestamps = parseTimestamps(data.moveTimestamps ?? parsed.data.moveTimestamps);
    const moveList = data.moveList ?? "";
    const pgn = buildChesscomPgn(headers, moveList, timestamps);
    const result = headers.Result && headers.Result !== "" ? headers.Result : "*";

    return {
        pgn,
        headers,
        isFinished: data.isFinished ?? result !== "*",
        result,
        resultMessage: data.resultMessage ?? undefined,
        plyCount: data.plyCount ?? Math.floor(moveList.length / 2),
        gameType,
    };
}

/**
 * Fetches a Chess.com live/daily game through the same public callback used by
 * the existing game importer and returns a PGN with clock annotations.
 *
 * A bare game id does not tell us whether it belongs to a live or a daily game,
 * and each callback only serves its own kind. If the requested endpoint answers
 * 404 we retry the other one, so passing just an id works for both kinds.
 */
export async function getLiveChesscomGame(
    gameId: string,
    gameType: ChesscomGameType = "live",
): Promise<ChesscomLiveGame> {
    try {
        return await fetchChesscomGame(gameId, gameType);
    } catch (error) {
        if (error instanceof Error && error.name === "ChesscomGameNotFound") {
            const fallback: ChesscomGameType = gameType === "live" ? "daily" : "live";
            return fetchChesscomGame(gameId, fallback);
        }
        throw error;
    }
}

export function getChesscomGameTitle(headers: Record<string, string>) {
    return `${headers.White || "?"} - ${headers.Black || "?"}`;
}
