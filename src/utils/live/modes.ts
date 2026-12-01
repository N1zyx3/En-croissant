export const CHESS_VARIANTS = [
    "standard",
    "chess960",
    "crazyhouse",
    "antichess",
    "atomic",
    "horde",
    "kingOfTheHill",
    "racingKings",
    "threeCheck",
] as const;

export type ChessVariant = (typeof CHESS_VARIANTS)[number];

export const TIME_CONTROLS = [
    "ultraBullet",
    "bullet",
    "blitz",
    "rapid",
    "classical",
    "other",
] as const;

export type TimeControlMode = (typeof TIME_CONTROLS)[number];

const TV_CHANNEL_VARIANTS: Record<string, ChessVariant> = {
    chess960: "chess960",
    crazyhouse: "crazyhouse",
    antichess: "antichess",
    atomic: "atomic",
    horde: "horde",
    kingOfTheHill: "kingOfTheHill",
    racingKings: "racingKings",
    threeCheck: "threeCheck",
};

const TV_CHANNEL_TIME_CONTROLS: Record<string, TimeControlMode> = {
    ultraBullet: "ultraBullet",
    bullet: "bullet",
    blitz: "blitz",
    rapid: "rapid",
    classical: "classical",
};

/** Lichess TV channels that are not variants play standard chess. */
export function getTvVariant(channel: string): ChessVariant {
    return TV_CHANNEL_VARIANTS[channel] ?? "standard";
}

/** Variant channels and miscellaneous channels have no fixed time control. */
export function getTvTimeControl(channel: string): TimeControlMode {
    return TV_CHANNEL_TIME_CONTROLS[channel] ?? "other";
}

const VARIANT_KEYWORDS: [RegExp, ChessVariant][] = [
    [/\bchess\s*960\b|\bfischer\s*random\b|\bfreestyle\b/i, "chess960"],
    [/\bcrazyhouse\b/i, "crazyhouse"],
    [/\banti[-\s]?chess\b|\bgiveaway\b/i, "antichess"],
    [/\batomic\b/i, "atomic"],
    [/\bhorde\b/i, "horde"],
    [/\bking\s+of\s+the\s+hill\b/i, "kingOfTheHill"],
    [/\bracing\s+kings\b/i, "racingKings"],
    [/\bthree[-\s]?check\b|\b3[-\s]?check\b/i, "threeCheck"],
];

type BroadcastTourLike = {
    name: string;
    slug?: string;
    info?: {
        format?: string;
        tc?: string;
        fideTC?: string;
    };
};

/**
 * Broadcasts do not carry a structured variant field, so it is inferred from
 * the tournament name, slug and format. Everything unrecognised is standard.
 */
export function getBroadcastVariant(tour: BroadcastTourLike): ChessVariant {
    const haystack = `${tour.name} ${tour.slug ?? ""} ${tour.info?.format ?? ""}`;
    for (const [pattern, variant] of VARIANT_KEYWORDS) {
        if (pattern.test(haystack)) return variant;
    }
    return "standard";
}

function timeControlFromText(text: string): TimeControlMode {
    const value = text.toLowerCase();
    if (value.includes("ultrabullet")) return "ultraBullet";
    if (value.includes("bullet")) return "bullet";
    if (value.includes("blitz")) return "blitz";
    if (value.includes("rapid")) return "rapid";
    if (value.includes("classical") || value.includes("standard")) return "classical";

    const minutes = Number.parseFloat(
        value.match(/(\d+(?:\.\d+)?)\s*min/)?.[1] ??
            value.match(/^\s*(\d+(?:\.\d+)?)\s*\+/)?.[1] ??
            "",
    );
    if (Number.isFinite(minutes)) {
        if (minutes <= 2) return "bullet";
        if (minutes <= 5) return "blitz";
        if (minutes <= 15) return "rapid";
        return "classical";
    }

    return "other";
}

export function getBroadcastTimeControl(info?: BroadcastTourLike["info"]): TimeControlMode {
    if (!info) return "other";
    switch (info.fideTC?.toLowerCase()) {
        case "standard":
        case "classical":
            return "classical";
        case "rapid":
            return "rapid";
        case "blitz":
            return "blitz";
        case "bullet":
            return "bullet";
    }
    return info.tc ? timeControlFromText(info.tc) : "other";
}
