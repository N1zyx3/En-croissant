import { fetch } from "@tauri-apps/plugin-http";
import { z } from "zod";
import { apiHeaders } from "@/utils/http";
import { splitPgnGames, type SplitPgnGame } from "./splitPgn";

const baseURL = "https://lichess.org";

const tvChannelSchema = z.object({
    user: z
        .object({
            name: z.string(),
            id: z.string().optional(),
            title: z.string().optional(),
        })
        .nullish(),
    rating: z.number(),
    gameId: z.string(),
    color: z.enum(["white", "black"]),
});

const tvChannelsSchema = z.record(tvChannelSchema);

const broadcastTourSchema = z.object({
    id: z.string(),
    name: z.string(),
    slug: z.string().optional(),
    tier: z.number().optional(),
    info: z
        .object({
            format: z.string().optional(),
            tc: z.string().optional(),
            players: z.unknown().optional(),
        })
        .passthrough()
        .optional(),
});

const broadcastRoundSchema = z.object({
    id: z.string(),
    name: z.string(),
    slug: z.string().optional(),
    startsAt: z.union([z.string(), z.number()]).optional(),
    url: z.string().optional(),
});

const broadcastTopSchema = z.object({
    active: z.array(
        z.object({
            tour: broadcastTourSchema,
            round: broadcastRoundSchema,
        }),
    ),
});

export type TvChannel = z.infer<typeof tvChannelSchema> & { channel: string };
export type BroadcastTour = z.infer<typeof broadcastTourSchema>;
export type BroadcastRound = z.infer<typeof broadcastRoundSchema>;
export type ActiveBroadcast = z.infer<typeof broadcastTopSchema>["active"][number];
export type RoundGame = SplitPgnGame;

async function getJson(url: string) {
    const response = await fetch(url, {
        headers: apiHeaders({ Accept: "application/json" }),
        method: "GET",
    });
    if (!response.ok) {
        throw new Error(`Lichess request failed (${response.status}): ${url}`);
    }
    return response.json();
}

async function getText(url: string) {
    const response = await fetch(url, {
        headers: apiHeaders(),
        method: "GET",
    });
    if (!response.ok) {
        throw new Error(`Lichess request failed (${response.status}): ${url}`);
    }
    return response.text();
}

export async function getTvChannels(): Promise<TvChannel[]> {
    const data = await getJson(`${baseURL}/api/tv/channels`);
    const parsed = tvChannelsSchema.parse(data);
    return Object.entries(parsed).map(([channel, value]) => ({ ...value, channel }));
}

export async function getTvGamePgn(gameId: string): Promise<string> {
    // Lichess accepts the first eight characters of a game id.
    const id = gameId.slice(0, 8);
    return getText(
        `${baseURL}/game/export/${encodeURIComponent(id)}?clocks=true&evals=true&literate=false`,
    );
}

export async function getActiveBroadcasts(): Promise<ActiveBroadcast[]> {
    const data = await getJson(`${baseURL}/api/broadcast/top`);
    return broadcastTopSchema.parse(data).active;
}

export async function getRoundGames(roundId: string): Promise<RoundGame[]> {
    const pgn = await getText(`${baseURL}/api/broadcast/round/${encodeURIComponent(roundId)}.pgn`);
    return splitPgnGames(pgn);
}
