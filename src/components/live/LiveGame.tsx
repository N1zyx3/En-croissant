import { Box, Paper, Portal, Stack } from "@mantine/core";
import { useLoaderData, useNavigate } from "@tanstack/react-router";
import { useAtom, useAtomValue, useSetAtom, useStore as useJotaiStore } from "jotai";
import { useCallback, useContext, useEffect, useRef } from "react";
import { useStore } from "zustand";
import {
  currentAnalysisTabAtom,
  enginesAtom,
  exploreLiveFamily,
  followLiveFamily,
  liveEngineInitializedFamily,
  livePollIntervalFamily,
  liveRefreshFamily,
  tabEngineSettingsFamily,
  tabsAtom,
} from "@/state/atoms";
import { parsePGN } from "@/utils/chess";
import { getTvChannels, getTvGamePgn } from "@/utils/live/lichess";
import { saveToFile, type Tab } from "@/utils/tabs";
import { countMainPly, type TreeState } from "@/utils/treeReducer";
import Board from "../boards/Board";
import EvalListener from "../boards/EvalListener";
import GameNotation from "../common/GameNotation";
import MoveControls from "../common/MoveControls";
import { TreeStateContext } from "../common/TreeStateContext";
import AnalysisPanel from "../panels/analysis/AnalysisPanel";
import LiveAnnotator from "./LiveAnnotator";
import LiveHeader from "./LiveHeader";
import classes from "./LiveGame.module.css";
import LiveSync from "./LiveSync";

type ExploreSession = { sourceKey: string; snapshot: TreeState };

// Sessions live outside the component so switching tabs and coming back still
// discards the sandbox instead of leaving fake moves in the live PGN.
const exploreSessions = new Map<string, ExploreSession>();

function LiveGame({ tab }: { tab: Tab }) {
  const { documentDir } = useLoaderData({ from: "/" });
  const navigate = useNavigate();
  const store = useContext(TreeStateContext)!;
  const atomStore = useJotaiStore();
  const setTabs = useSetAtom(tabsAtom);
  const [, setAnalysisTab] = useAtom(currentAnalysisTabAtom);
  const engines = useAtomValue(enginesAtom);
  const [followLive, setFollowLive] = useAtom(followLiveFamily(tab.value));
  const [exploring, setExploring] = useAtom(exploreLiveFamily(tab.value));
  const [engineInitialized, setEngineInitialized] = useAtom(liveEngineInitializedFamily(tab.value));
  const [, setPollInterval] = useAtom(livePollIntervalFamily(tab.value));
  const [, setRefreshNonce] = useAtom(liveRefreshFamily(tab.value));

  const position = useStore(store, (s) => s.position);
  const mainlinePly = useStore(store, (s) => countMainPly(s.root));

  const boardRef = useRef<HTMLDivElement | null>(null);
  const initialized = useRef(false);
  const sourceKey = JSON.stringify(tab.liveSource ?? null);

  // A different live game must never inherit another game's sandbox snapshot.
  // If the tab was simply remounted for the same game, drop the sandbox moves.
  useEffect(() => {
    const session = exploreSessions.get(tab.value);
    exploreSessions.delete(tab.value);
    if (session?.sourceKey === sourceKey) {
      store.getState().setState(session.snapshot);
      store.getState().goToEnd();
    }
    setExploring(false);
  }, [sourceKey, tab.value, setExploring, store]);

  // Live tabs analyse on their own: enable the first loaded engine for 1.5s
  // per position, once per tab, so a later user choice is not overwritten.
  useEffect(() => {
    if (engineInitialized) return;
    const engine = (engines ?? []).find((item) => item.loaded);
    if (!engine) return;

    atomStore.set(
      tabEngineSettingsFamily({
        tab: tab.value,
        engineId: engine.id,
        defaultSettings: engine.settings ?? undefined,
        defaultGo: engine.go ?? undefined,
      }),
      {
        enabled: true,
        settings: engine.settings ?? [],
        go: { t: "Time", c: 1500 },
        synced: false,
      },
    );
    setEngineInitialized(true);
  }, [atomStore, engineInitialized, engines, setEngineInitialized, tab.value]);

  useEffect(() => {
    const kind = tab.liveSource?.kind;
    setPollInterval(kind === "lichess-broadcast" ? 5000 : kind === "chesscom" ? 3000 : 2000);
  }, [tab.liveSource?.kind, setPollInterval]);

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      if (followLive) {
        store.getState().goToEnd();
      }
      return;
    }
    if (!followLive) return;
    if (position.length !== mainlinePly || position.some((index) => index !== 0)) {
      setFollowLive(false);
    }
  }, [position, mainlinePly, followLive, setFollowLive, store]);

  const handleAnalyze = useCallback(() => {
    setTabs((previous) =>
      previous.map((item) =>
        item.value === tab.value ? { ...item, type: "analysis", liveSource: undefined } : item,
      ),
    );
  }, [setTabs, tab.value]);

  const handleSavePgn = useCallback(async () => {
    await saveToFile({
      dir: documentDir,
      tab,
      setTabs,
      store,
      isUserSave: true,
    });
  }, [documentDir, tab, setTabs, store]);

  const handleRefresh = useCallback(async () => {
    const source = tab.liveSource;
    if (source?.kind === "lichess-tv") {
      try {
        const channels = await getTvChannels();
        const channel = channels.find((item) => item.channel === source.channel);
        if (channel && channel.gameId !== source.gameId) {
          const pgn = await getTvGamePgn(channel.gameId);
          store.getState().setState(await parsePGN(pgn));
          setTabs((previous) =>
            previous.map((item) =>
              item.value === tab.value && item.liveSource?.kind === "lichess-tv"
                ? {
                    ...item,
                    liveSource: { ...item.liveSource, gameId: channel.gameId },
                  }
                : item,
            ),
          );
          setFollowLive(true);
          store.getState().goToEnd();
        }
      } catch (error) {
        console.error("Failed to refresh live channel", error);
      }
    }
    setRefreshNonce((value) => value + 1);
  }, [tab.liveSource, tab.value, setTabs, setFollowLive, setRefreshNonce, store]);

  const handleChangeGame = useCallback(() => {
    navigate({ to: "/live" });
  }, [navigate]);

  // Exploring is a sandbox: keep a snapshot of the real game and restore it on
  // exit, so the viewer's moves never leak into the live PGN.
  const handleToggleExplore = useCallback(() => {
    if (!exploring) {
      const state = store.getState();
      exploreSessions.set(tab.value, {
        sourceKey,
        snapshot: {
          root: state.root,
          headers: state.headers,
          position: state.position,
          dirty: state.dirty,
          report: state.report,
        },
      });
      setFollowLive(false);
      setExploring(true);
      return;
    }

    const session = exploreSessions.get(tab.value);
    exploreSessions.delete(tab.value);
    setExploring(false);
    if (session?.sourceKey === sourceKey) {
      store.getState().setState(session.snapshot);
    }
    setFollowLive(true);
    store.getState().goToEnd();
  }, [exploring, setExploring, setFollowLive, sourceKey, store, tab.value]);

  const handleShowReport = useCallback(() => {
    setAnalysisTab("report");
  }, [setAnalysisTab]);

  return (
    <>
      <EvalListener />
      <LiveAnnotator tab={tab} />
      <LiveSync tab={tab} />
      <Portal target="#left" style={{ height: "100%" }}>
        <div className={`${classes.boardArea} ${exploring ? classes.exploring : ""}`}>
          <Board
            editingMode={false}
            viewOnly={!exploring}
            disableVariations={!exploring}
            alwaysShowDests={exploring ? true : undefined}
            boardRef={boardRef}
          />
        </div>
      </Portal>
      <Portal target="#topRight" style={{ height: "100%" }}>
        <Paper withBorder h="100%" p="sm">
          <Stack h="100%" gap="xs">
            <LiveHeader
              tab={tab}
              exploring={exploring}
              onToggleExplore={handleToggleExplore}
              onAnalyze={handleAnalyze}
              onSavePgn={handleSavePgn}
              onRefresh={handleRefresh}
              onChangeGame={handleChangeGame}
              onShowReport={handleShowReport}
            />
            <Box style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
              <AnalysisPanel />
            </Box>
          </Stack>
        </Paper>
      </Portal>
      <Portal target="#bottomRight" style={{ height: "100%" }}>
        <Stack h="100%" gap="xs">
          <GameNotation topBar />
          <MoveControls readOnly />
        </Stack>
      </Portal>
    </>
  );
}

export default LiveGame;
