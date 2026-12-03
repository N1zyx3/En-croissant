import { makeUci, type Move } from "chessops";
import { useAtom } from "jotai";
import { useContext, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  exploreLiveFamily,
  followLiveFamily,
  livePollIntervalFamily,
  liveRefreshFamily,
  liveStatusFamily,
} from "@/state/atoms";
import { parsePGN } from "@/utils/chess";
import { getLiveChesscomGame } from "@/utils/live/chesscom";
import { getRoundGames, getTvChannels, getTvGamePgn } from "@/utils/live/lichess";
import { isPrefix } from "@/utils/misc";
import type { Tab } from "@/utils/tabs";
import type { TreeNode } from "@/utils/treeReducer";
import { TreeStateContext } from "../common/TreeStateContext";

type MainlineNode = { node: TreeNode; uci: string };
type QueuedMove = { move: Move; uci: string; clock?: number };

// New plies are revealed one by one instead of jumping several moves at once.
// Large backlogs are sped up so the board can catch up.
const MOVE_REVEAL_DELAY = 250;
const FAST_MOVE_REVEAL_DELAY = 100;
const FAST_REVEAL_BACKLOG = 8;

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getMainlineNodes(root: TreeNode): MainlineNode[] {
  const nodes: MainlineNode[] = [];
  let node = root;
  while (node.children.length > 0) {
    node = node.children[0];
    if (node.move) {
      nodes.push({ node, uci: makeUci(node.move) });
    }
  }
  return nodes;
}

type Translate = (key: string) => string;

async function getLivePgn(tab: Tab, t: Translate): Promise<string> {
  const source = tab.liveSource;
  if (!source) {
    throw new Error(t("Live.Error.NoSource"));
  }

  if (source.kind === "lichess-tv") {
    let gameId = source.gameId;
    if (!gameId) {
      const channels = await getTvChannels();
      gameId = channels.find((channel) => channel.channel === source.channel)?.gameId;
    }
    if (!gameId) {
      throw new Error(t("Live.Error.NoChannelGame"));
    }
    return getTvGamePgn(gameId);
  }

  if (source.kind === "lichess-broadcast") {
    const games = await getRoundGames(source.roundId);
    const game = games.find((entry) => entry.headers.GameURL === source.gameUrl) ?? games[0];
    if (!game) {
      throw new Error(t("Live.Error.GameNotFound"));
    }
    return game.pgn;
  }

  if (source.kind === "chesscom") {
    const game = await getLiveChesscomGame(source.gameId, source.gameType ?? "live");
    return game.pgn;
  }

  throw new Error(t("Live.Error.UnknownSource"));
}

function LiveSync({ tab }: { tab: Tab }) {
  const { t } = useTranslation();
  const store = useContext(TreeStateContext)!;
  const [followLive] = useAtom(followLiveFamily(tab.value));
  const [exploring] = useAtom(exploreLiveFamily(tab.value));
  const [pollInterval] = useAtom(livePollIntervalFamily(tab.value));
  const [refreshNonce] = useAtom(liveRefreshFamily(tab.value));
  const [, setStatus] = useAtom(liveStatusFamily(tab.value));

  const followLiveRef = useRef(followLive);
  useEffect(() => {
    followLiveRef.current = followLive;
  }, [followLive]);

  const sourceKey = JSON.stringify(tab.liveSource ?? null);

  useEffect(() => {
    if (!tab.liveSource) {
      setStatus({ status: "error", message: t("Live.Error.NoSource") });
      return;
    }

    // The viewer is trying their own line: stop fetching and let the board keep
    // the explored position until they leave the mode.
    if (exploring) return;

    let cancelled = false;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let draining = false;
    const queue: QueuedMove[] = [];

    async function drainQueue() {
      if (draining) return;
      draining = true;
      try {
        while (!cancelled && queue.length > 0) {
          const entry = queue.shift()!;
          store.getState().appendMove({
            payload: entry.move,
            clock: entry.clock,
            changePosition: followLiveRef.current,
          });

          // Only pace the animation when the board is following the game and
          // more moves are waiting. Otherwise there is nothing to show.
          if (!cancelled && followLiveRef.current && queue.length > 0) {
            await wait(
              queue.length > FAST_REVEAL_BACKLOG ? FAST_MOVE_REVEAL_DELAY : MOVE_REVEAL_DELAY,
            );
          }
        }
      } finally {
        draining = false;
      }
    }

    async function poll() {
      if (cancelled || stopped) return;

      try {
        const pgn = await getLivePgn(tab, t);
        if (cancelled || stopped) return;

        const remoteTree = await parsePGN(pgn);
        if (cancelled || stopped) return;

        const localNodes = getMainlineNodes(store.getState().root);
        const remoteNodes = getMainlineNodes(remoteTree.root);

        const localUci = localNodes.map((entry) => entry.uci);
        const queuedUci = queue.map((entry) => entry.uci);
        const expectedUci = [...localUci, ...queuedUci];
        const remoteUci = remoteNodes.map((entry) => entry.uci);

        if (remoteUci.length >= expectedUci.length && isPrefix(expectedUci, remoteUci)) {
          for (const entry of remoteNodes.slice(expectedUci.length)) {
            queue.push({
              move: entry.node.move!,
              uci: entry.uci,
              clock: entry.node.clock !== undefined ? entry.node.clock * 1000 : undefined,
            });
          }
          void drainQueue();
        }

        const finished = remoteTree.headers.result !== "*";
        if (finished) {
          store.getState().setResult(remoteTree.headers.result);
        }

        setStatus({
          status: finished ? "finished" : "live",
          updatedAt: Date.now(),
        });

        if (finished) {
          stopped = true;
        }
      } catch (error) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : t("Live.Error.Refresh");
        setStatus({ status: "error", message });
      } finally {
        if (!cancelled && !stopped) {
          timer = setTimeout(poll, pollInterval);
        }
      }
    }

    poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [sourceKey, refreshNonce, pollInterval, exploring, store, tab, setStatus, t]);

  return null;
}

export default LiveSync;
