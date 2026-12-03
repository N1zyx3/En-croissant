import {
  Accordion,
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  ScrollArea,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import {
  IconAlertCircle,
  IconBroadcast,
  IconPlayerPlay,
  IconRefresh,
  IconSearch,
} from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import { useAtom, useSetAtom } from "jotai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { activeTabAtom, tabsAtom } from "@/state/atoms";
import {
  getChesscomGameType,
  getLiveChesscomGame,
  parseChesscomGameId,
} from "@/utils/live/chesscom";
import {
  type ActiveBroadcast,
  getActiveBroadcasts,
  getRoundGames,
  getTvChannels,
  getTvGamePlayers,
  getTvGamePgn,
  type RoundGame,
  type TvChannel,
  type TvGamePlayers,
} from "@/utils/live/lichess";
import { getGameTitle, splitPgnGames } from "@/utils/live/splitPgn";
import {
  getBroadcastTimeControl,
  getBroadcastVariant,
  getTvTimeControl,
  getTvVariant,
} from "@/utils/live/modes";
import { createTab, type LiveSource } from "@/utils/tabs";
import classes from "./LivePage.module.css";

const CHANNEL_ORDER = [
  "best",
  "bullet",
  "blitz",
  "rapid",
  "classical",
  "ultraBullet",
  "chess960",
  "crazyhouse",
  "antichess",
  "atomic",
  "horde",
  "kingOfTheHill",
  "racingKings",
  "threeCheck",
  "computer",
  "bot",
];

function LivePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [, setTabs] = useAtom(tabsAtom);
  const setActiveTab = useSetAtom(activeTabAtom);

  const [channels, setChannels] = useState<TvChannel[]>([]);
  const [channelPlayers, setChannelPlayers] = useState<Record<string, TvGamePlayers>>({});
  const channelPlayersRef = useRef<Record<string, TvGamePlayers>>({});
  const [broadcasts, setBroadcasts] = useState<ActiveBroadcast[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);

  const [search, setSearch] = useState("");
  const [tier, setTier] = useState<string | null>("3");
  const [tvVariant, setTvVariant] = useState<string>("all");
  const [tvTimeControl, setTvTimeControl] = useState<string>("all");
  const [broadcastVariant, setBroadcastVariant] = useState<string>("all");
  const [broadcastTimeControl, setBroadcastTimeControl] = useState<string>("all");
  const [openRound, setOpenRound] = useState<string | null>(null);
  const [roundGames, setRoundGames] = useState<Record<string, RoundGame[]>>({});
  const [roundLoading, setRoundLoading] = useState<Record<string, boolean>>({});
  const [roundErrors, setRoundErrors] = useState<Record<string, string>>({});
  const [openingGame, setOpeningGame] = useState<string | null>(null);
  const [chesscomInput, setChesscomInput] = useState("");
  const [chesscomError, setChesscomError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [tvResult, broadcastResult] = await Promise.allSettled([
      getTvChannels(),
      getActiveBroadcasts(),
    ]);

    if (tvResult.status === "fulfilled") {
      setChannels(tvResult.value);
    }
    if (broadcastResult.status === "fulfilled") {
      setBroadcasts(broadcastResult.value);
    }

    const failures = [tvResult, broadcastResult].filter((result) => result.status === "rejected");
    if (failures.length > 0) {
      const reason = failures[0].status === "rejected" ? failures[0].reason : null;
      setError(reason instanceof Error ? reason.message : t("Live.Error.Load"));
    } else {
      setError(null);
    }

    setLastUpdated(Date.now());
    setLoading(false);
  }, [t]);

  useEffect(() => {
    load();
    const interval = setInterval(load, 30000);
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    const pending = channels.filter((channel) => !channelPlayersRef.current[channel.gameId]);
    if (pending.length === 0) return;

    void Promise.all(
      pending.map(async (channel) => {
        try {
          const players = await getTvGamePlayers(channel.gameId);
          if (cancelled || channelPlayersRef.current[channel.gameId]) return;
          channelPlayersRef.current[channel.gameId] = players;
          setChannelPlayers((previous) => ({ ...previous, [channel.gameId]: players }));
        } catch {
          // The opponent is optional; the card still shows the channel player.
        }
      }),
    );

    return () => {
      cancelled = true;
    };
  }, [channels]);

  const sortedChannels = useMemo(() => {
    return [...channels].sort((a, b) => {
      const aIndex = CHANNEL_ORDER.indexOf(a.channel);
      const bIndex = CHANNEL_ORDER.indexOf(b.channel);
      if (aIndex === -1 && bIndex === -1) return a.channel.localeCompare(b.channel);
      if (aIndex === -1) return 1;
      if (bIndex === -1) return -1;
      return aIndex - bIndex;
    });
  }, [channels]);

  const variantOptions = [
    { value: "all", label: t("Live.Filters.AllVariants") },
    { value: "standard", label: t("Live.Variant.Standard") },
    { value: "chess960", label: t("Live.Variant.Chess960") },
    { value: "crazyhouse", label: t("Live.Variant.Crazyhouse") },
    { value: "antichess", label: t("Live.Variant.Antichess") },
    { value: "atomic", label: t("Live.Variant.Atomic") },
    { value: "horde", label: t("Live.Variant.Horde") },
    { value: "kingOfTheHill", label: t("Live.Variant.KingOfTheHill") },
    { value: "racingKings", label: t("Live.Variant.RacingKings") },
    { value: "threeCheck", label: t("Live.Variant.ThreeCheck") },
  ];

  const tvTimeControlOptions = [
    { value: "all", label: t("Live.Filters.AllTimeControls") },
    { value: "ultraBullet", label: t("Live.Time.UltraBullet") },
    { value: "bullet", label: t("Live.Time.Bullet") },
    { value: "blitz", label: t("Live.Time.Blitz") },
    { value: "rapid", label: t("Live.Time.Rapid") },
    { value: "classical", label: t("Live.Time.Classical") },
    { value: "other", label: t("Live.Time.Other") },
  ];

  const broadcastTimeControlOptions = [
    { value: "all", label: t("Live.Filters.AllTimeControls") },
    { value: "classical", label: t("Live.Time.Classical") },
    { value: "rapid", label: t("Live.Time.Rapid") },
    { value: "blitz", label: t("Live.Time.Blitz") },
    { value: "other", label: t("Live.Time.Other") },
  ];

  const filteredChannels = useMemo(
    () =>
      sortedChannels.filter(
        (channel) =>
          (tvVariant === "all" || getTvVariant(channel.channel) === tvVariant) &&
          (tvTimeControl === "all" || getTvTimeControl(channel.channel) === tvTimeControl),
      ),
    [sortedChannels, tvTimeControl, tvVariant],
  );

  const filteredBroadcasts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const minimumTier = tier === "all" ? null : Number(tier);
    return broadcasts.filter((entry) => {
      if (minimumTier !== null && (entry.tour.tier ?? 0) < minimumTier) {
        return false;
      }
      if (broadcastVariant !== "all" && getBroadcastVariant(entry.tour) !== broadcastVariant) {
        return false;
      }
      if (
        broadcastTimeControl !== "all" &&
        getBroadcastTimeControl(entry.tour.info) !== broadcastTimeControl
      ) {
        return false;
      }
      if (!query) return true;
      return (
        entry.tour.name.toLowerCase().includes(query) ||
        entry.round.name.toLowerCase().includes(query)
      );
    });
  }, [broadcastTimeControl, broadcastVariant, broadcasts, search, tier]);

  const loadRound = useCallback(
    async (roundId: string) => {
      if (roundGames[roundId] || roundLoading[roundId]) return;
      setRoundLoading((previous) => ({ ...previous, [roundId]: true }));
      try {
        const games = await getRoundGames(roundId);
        setRoundGames((previous) => ({ ...previous, [roundId]: games }));
        setRoundErrors((previous) => {
          const next = { ...previous };
          delete next[roundId];
          return next;
        });
      } catch (roundError) {
        setRoundErrors((previous) => ({
          ...previous,
          [roundId]: roundError instanceof Error ? roundError.message : t("Live.Error.Load"),
        }));
      } finally {
        setRoundLoading((previous) => ({ ...previous, [roundId]: false }));
      }
    },
    [roundGames, roundLoading, t],
  );

  const openLiveTab = useCallback(
    async (name: string, pgn: string, liveSource: LiveSource) => {
      setOpeningGame(name);
      try {
        await createTab({
          tab: { name, type: "live", liveSource },
          setTabs,
          setActiveTab,
          pgn,
        });
        navigate({ to: "/" });
      } catch (openError) {
        setError(openError instanceof Error ? openError.message : t("Live.Error.Load"));
      } finally {
        setOpeningGame(null);
      }
    },
    [navigate, setActiveTab, setTabs, t],
  );

  const watchChannel = useCallback(
    async (channel: TvChannel) => {
      setOpeningGame(channel.channel);
      try {
        const pgn = await getTvGamePgn(channel.gameId);
        const headers = splitPgnGames(pgn)[0]?.headers ?? {};
        await openLiveTab(getGameTitle(headers), pgn, {
          kind: "lichess-tv",
          channel: channel.channel,
          gameId: channel.gameId,
        });
      } catch (watchError) {
        setError(watchError instanceof Error ? watchError.message : t("Live.Error.Load"));
      } finally {
        setOpeningGame(null);
      }
    },
    [openLiveTab, t],
  );

  const watchRoundGame = useCallback(
    async (entry: ActiveBroadcast, game: RoundGame) => {
      const gameUrl = game.headers.GameURL || game.headers.Site || undefined;
      await openLiveTab(getGameTitle(game.headers), game.pgn, {
        kind: "lichess-broadcast",
        tourId: entry.tour.id,
        roundId: entry.round.id,
        gameUrl,
      });
    },
    [openLiveTab],
  );

  const watchChesscom = useCallback(async () => {
    const gameId = parseChesscomGameId(chesscomInput);
    if (!gameId) {
      setChesscomError(t("Live.Chesscom.Invalid"));
      return;
    }

    const gameType = getChesscomGameType(chesscomInput);
    setOpeningGame(`chesscom:${gameId}`);
    setChesscomError(null);
    try {
      const game = await getLiveChesscomGame(gameId, gameType);
      await openLiveTab(getGameTitle(game.headers), game.pgn, {
        kind: "chesscom",
        gameId,
        gameType: game.gameType,
      });
    } catch (watchError) {
      setChesscomError(watchError instanceof Error ? watchError.message : t("Live.Chesscom.Error"));
    } finally {
      setOpeningGame(null);
    }
  }, [chesscomInput, openLiveTab, t]);

  return (
    <ScrollArea className={classes.page} offsetScrollbars>
      <Stack p="md" gap="lg" className={classes.scroll}>
        <Group justify="space-between" align="flex-end">
          <div>
            <Title order={2}>{t("Live.Title")}</Title>
            <Text size="sm" c="dimmed">
              {t("Live.Description")}
            </Text>
          </div>
          <Group gap="xs">
            {lastUpdated && (
              <Text size="xs" c="dimmed">
                {new Date(lastUpdated).toLocaleTimeString()}
              </Text>
            )}
            <Button
              variant="default"
              leftSection={<IconRefresh size="1rem" />}
              onClick={load}
              loading={loading}
            >
              {t("Live.Refresh")}
            </Button>
          </Group>
        </Group>

        {error && (
          <Alert color="red" icon={<IconAlertCircle size="1rem" />} title={t("Live.Error.Load")}>
            {error}
          </Alert>
        )}

        <Stack gap="sm">
          <Group justify="space-between" align="center" wrap="wrap">
            <Group gap="xs">
              <IconBroadcast size="1.25rem" />
              <Title order={4}>{t("Live.Tv.Title")}</Title>
            </Group>
            <Group gap="xs">
              <Select
                size="xs"
                w={160}
                aria-label={t("Live.Filters.Variant")}
                value={tvVariant}
                onChange={(value) => setTvVariant(value ?? "all")}
                data={variantOptions}
                allowDeselect={false}
              />
              <Select
                size="xs"
                w={150}
                aria-label={t("Live.Filters.TimeControl")}
                value={tvTimeControl}
                onChange={(value) => setTvTimeControl(value ?? "all")}
                data={tvTimeControlOptions}
                allowDeselect={false}
              />
            </Group>
          </Group>
          {loading && channels.length === 0 ? (
            <Group justify="center" p="lg">
              <Loader size="sm" />
            </Group>
          ) : sortedChannels.length === 0 ? (
            <Text size="sm" c="dimmed">
              {t("Live.Tv.Empty")}
            </Text>
          ) : filteredChannels.length === 0 ? (
            <Text size="sm" c="dimmed">
              {t("Live.Filters.NoMatches")}
            </Text>
          ) : (
            <div className={classes.channelGrid}>
              {filteredChannels.map((channel) => {
                const players = channelPlayers[channel.gameId];
                const opponent =
                  players && (channel.color === "white" ? players.black : players.white);
                return (
                  <Card key={channel.channel} withBorder p="sm" className={classes.channelCard}>
                    <Stack gap="xs" justify="space-between" h="100%">
                      <div className={classes.channelHeader}>
                        <Group justify="space-between" wrap="nowrap">
                          <Badge variant="light">{channel.channel}</Badge>
                          <Text size="xs" c="dimmed">
                            {channel.color === "white"
                              ? t("Live.Color.White")
                              : t("Live.Color.Black")}
                          </Text>
                        </Group>
                        <Text fw={600} size="sm" truncate mt={4}>
                          {channel.user?.title ? `${channel.user.title} ` : ""}
                          {channel.user?.name ?? "?"}
                        </Text>
                        {opponent && (
                          <Text size="xs" c="dimmed" truncate>
                            {t("Live.Vs")} {opponent.title ? `${opponent.title} ` : ""}
                            {opponent.name}
                            {opponent.rating !== undefined ? ` (${opponent.rating})` : ""}
                          </Text>
                        )}
                        <Text size="xs" c="dimmed">
                          {channel.rating}
                        </Text>
                      </div>
                      <Button
                        size="compact-sm"
                        variant="light"
                        leftSection={<IconPlayerPlay size="0.875rem" />}
                        loading={openingGame === channel.channel}
                        onClick={() => watchChannel(channel)}
                      >
                        {t("Live.Watch")}
                      </Button>
                    </Stack>
                  </Card>
                );
              })}
            </div>
          )}
        </Stack>

        <Stack gap="sm">
          <Group gap="xs">
            <IconBroadcast size="1.25rem" />
            <Title order={4}>{t("Live.Chesscom.Title")}</Title>
          </Group>
          <Text size="sm" c="dimmed">
            {t("Live.Chesscom.Hint")}
          </Text>
          <Group align="flex-start" wrap="nowrap">
            <TextInput
              flex={1}
              placeholder={t("Live.Chesscom.Placeholder")}
              value={chesscomInput}
              error={chesscomError}
              onChange={(event) => {
                setChesscomInput(event.currentTarget.value);
                if (chesscomError) setChesscomError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") watchChesscom();
              }}
            />
            <Button
              variant="light"
              leftSection={<IconPlayerPlay size="0.875rem" />}
              loading={openingGame?.startsWith("chesscom:")}
              onClick={watchChesscom}
            >
              {t("Live.Watch")}
            </Button>
          </Group>
        </Stack>

        <Stack gap="sm">
          <Group justify="space-between" align="center" wrap="wrap">
            <Group gap="xs">
              <IconBroadcast size="1.25rem" />
              <Title order={4}>{t("Live.Broadcasts.Title")}</Title>
            </Group>
            <Group gap="xs" wrap="wrap">
              <TextInput
                size="xs"
                placeholder={t("Live.Broadcasts.Search")}
                leftSection={<IconSearch size="0.875rem" />}
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
              />
              <Select
                size="xs"
                w={160}
                aria-label={t("Live.Filters.Variant")}
                value={broadcastVariant}
                onChange={(value) => setBroadcastVariant(value ?? "all")}
                data={variantOptions}
                allowDeselect={false}
              />
              <Select
                size="xs"
                w={150}
                aria-label={t("Live.Filters.TimeControl")}
                value={broadcastTimeControl}
                onChange={(value) => setBroadcastTimeControl(value ?? "all")}
                data={broadcastTimeControlOptions}
                allowDeselect={false}
              />
              <Select
                size="xs"
                value={tier}
                onChange={setTier}
                data={[
                  { value: "all", label: t("Live.Broadcasts.Tier.All") },
                  { value: "3", label: t("Live.Broadcasts.Tier.ThreePlus") },
                  { value: "4", label: t("Live.Broadcasts.Tier.FourPlus") },
                ]}
              />
            </Group>
          </Group>

          {broadcasts.length === 0 ? (
            <Text size="sm" c="dimmed">
              {t("Live.Broadcasts.Empty")}
            </Text>
          ) : filteredBroadcasts.length === 0 ? (
            <Text size="sm" c="dimmed">
              {t("Live.Filters.NoMatches")}
            </Text>
          ) : (
            <Accordion
              variant="separated"
              value={openRound}
              onChange={(value) => {
                setOpenRound(value);
                if (value) loadRound(value);
              }}
            >
              {filteredBroadcasts.map((entry) => {
                const games = roundGames[entry.round.id];
                const gamesError = roundErrors[entry.round.id];
                const gamesLoading = roundLoading[entry.round.id];
                return (
                  <Accordion.Item key={entry.round.id} value={entry.round.id}>
                    <Accordion.Control>
                      <Group justify="space-between" wrap="nowrap">
                        <div style={{ minWidth: 0 }}>
                          <Text fw={600} size="sm" truncate>
                            {entry.tour.name}
                          </Text>
                          <Text size="xs" c="dimmed" truncate>
                            {entry.round.name}
                          </Text>
                        </div>
                        <Group gap="xs" wrap="nowrap">
                          {entry.tour.info?.tc && (
                            <Badge variant="outline" size="sm">
                              {entry.tour.info.tc}
                            </Badge>
                          )}
                          {entry.tour.tier !== undefined && (
                            <Badge variant="light" size="sm">
                              {t("Live.Broadcasts.Tier.Short", { tier: entry.tour.tier })}
                            </Badge>
                          )}
                        </Group>
                      </Group>
                    </Accordion.Control>
                    <Accordion.Panel>
                      {gamesLoading && (
                        <Group justify="center" p="md">
                          <Loader size="sm" />
                        </Group>
                      )}
                      {gamesError && (
                        <Alert color="red" p="xs">
                          {gamesError}
                        </Alert>
                      )}
                      {games && games.length === 0 && (
                        <Text size="sm" c="dimmed">
                          {t("Live.Broadcasts.NoGames")}
                        </Text>
                      )}
                      {games?.map((game, index) => (
                        <Group
                          key={game.headers.GameURL ?? `${entry.round.id}-${index}`}
                          justify="space-between"
                          wrap="nowrap"
                          className={classes.gameRow}
                        >
                          <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
                            <Text size="sm" truncate>
                              {game.headers.White ?? "?"}
                            </Text>
                            <Text size="xs" c="dimmed">
                              {t("Live.Vs")}
                            </Text>
                            <Text size="sm" truncate>
                              {game.headers.Black ?? "?"}
                            </Text>
                            <Badge variant="outline" size="sm">
                              {game.headers.Result ?? "*"}
                            </Badge>
                          </Group>
                          <Button
                            size="compact-xs"
                            variant="light"
                            leftSection={<IconPlayerPlay size="0.75rem" />}
                            loading={openingGame === getGameTitle(game.headers)}
                            onClick={() => watchRoundGame(entry, game)}
                          >
                            {t("Live.Watch")}
                          </Button>
                        </Group>
                      ))}
                    </Accordion.Panel>
                  </Accordion.Item>
                );
              })}
            </Accordion>
          )}
        </Stack>
      </Stack>
    </ScrollArea>
  );
}

export default LivePage;
