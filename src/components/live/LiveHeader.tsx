import { Badge, Button, Group, Paper, Stack, Switch, Text } from "@mantine/core";
import {
  IconArrowsExchange,
  IconBroadcast,
  IconChevronsRight,
  IconDeviceFloppy,
  IconRefresh,
  IconWand,
  IconZoomCheck,
} from "@tabler/icons-react";
import { useAtom, useAtomValue } from "jotai";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { enginesAtom, followLiveFamily, liveStatusFamily, type LiveStatus } from "@/state/atoms";
import type { Tab } from "@/utils/tabs";
import { TreeStateContext } from "../common/TreeStateContext";

function getStatusLabel(status: LiveStatus, t: (key: string) => string) {
  if (status.status === "live") return t("Live.Status.Live");
  if (status.status === "finished") return t("Live.Status.Finished");
  if (status.status === "error") return t("Live.Status.Error");
  return t("Live.Status.Connecting");
}

function getStatusColor(status: LiveStatus["status"]) {
  if (status === "live") return "green";
  if (status === "finished") return "blue";
  if (status === "error") return "red";
  return "gray";
}

function getSourceLabel(tab: Tab, t: (key: string, values?: Record<string, unknown>) => string) {
  const source = tab.liveSource;
  if (!source) return t("Live.NoSource");
  if (source.kind === "lichess-tv") {
    return t("Live.Tv.Channel", { channel: source.channel });
  }
  if (source.kind === "lichess-broadcast") {
    return t("Live.Broadcast.Round", { round: source.roundId });
  }
  return t("Live.Chesscom.Game", { game: source.gameId });
}

function LiveHeader({
  tab,
  exploring,
  onToggleExplore,
  onAnalyze,
  onSavePgn,
  onRefresh,
  onChangeGame,
  onShowReport,
}: {
  tab: Tab;
  exploring: boolean;
  onToggleExplore: () => void;
  onAnalyze: () => void;
  onSavePgn: () => void;
  onRefresh: () => void;
  onChangeGame: () => void;
  onShowReport: () => void;
}) {
  const { t } = useTranslation();
  const store = useContext(TreeStateContext)!;
  const headers = useStore(store, (s) => s.headers);
  const goToEnd = useStore(store, (s) => s.goToEnd);
  const [followLive, setFollowLive] = useAtom(followLiveFamily(tab.value));
  const [status] = useAtom(liveStatusFamily(tab.value));
  const engines = useAtomValue(enginesAtom) ?? [];
  const hasLoadedEngine = engines.some((engine) => engine.loaded);

  return (
    <Paper withBorder p="sm">
      <Stack gap="xs">
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
            <Badge
              color={getStatusColor(status.status)}
              variant={status.status === "live" ? "filled" : "light"}
              leftSection={<IconBroadcast size="0.75rem" />}
            >
              {getStatusLabel(status, t)}
            </Badge>
            <Text size="xs" c="dimmed" truncate>
              {getSourceLabel(tab, t)}
            </Text>
          </Group>
          <Group gap={4} wrap="nowrap">
            <Button
              size="compact-xs"
              variant="subtle"
              leftSection={<IconArrowsExchange size="0.875rem" />}
              onClick={onChangeGame}
            >
              {t("Live.ChangeGame")}
            </Button>
            <Button
              size="compact-xs"
              variant="subtle"
              leftSection={<IconRefresh size="0.875rem" />}
              onClick={onRefresh}
            >
              {t("Live.Refresh")}
            </Button>
            <Button
              size="compact-xs"
              variant="subtle"
              leftSection={<IconDeviceFloppy size="0.875rem" />}
              onClick={onSavePgn}
            >
              {t("Live.SavePgn")}
            </Button>
            <Button
              size="compact-xs"
              variant="light"
              leftSection={<IconZoomCheck size="0.875rem" />}
              onClick={onAnalyze}
            >
              {t("Live.Analyze")}
            </Button>
          </Group>
        </Group>

        <Group gap={6} wrap="wrap">
          <Text fw={600} size="sm">
            {headers.white || "?"}
          </Text>
          {headers.white_elo ? (
            <Text size="xs" c="dimmed">
              ({headers.white_elo})
            </Text>
          ) : null}
          <Text size="xs" c="dimmed">
            {t("Live.Vs")}
          </Text>
          <Text fw={600} size="sm">
            {headers.black || "?"}
          </Text>
          {headers.black_elo ? (
            <Text size="xs" c="dimmed">
              ({headers.black_elo})
            </Text>
          ) : null}
          <Badge size="sm" variant="outline">
            {headers.result}
          </Badge>
          {status.status === "finished" && (
            <Button
              size="compact-xs"
              variant="light"
              leftSection={<IconZoomCheck size="0.875rem" />}
              onClick={onShowReport}
            >
              {t("Live.Report")}
            </Button>
          )}
        </Group>

        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Switch
            size="sm"
            checked={followLive}
            onChange={(event) => setFollowLive(event.currentTarget.checked)}
            label={t("Live.Follow")}
          />
          <Group gap={4} wrap="nowrap">
            <Button
              size="compact-xs"
              variant="default"
              leftSection={<IconChevronsRight size="0.875rem" />}
              onClick={() => {
                setFollowLive(true);
                goToEnd();
              }}
            >
              {t("Live.LastMove")}
            </Button>
            <Button
              size="compact-xs"
              variant={exploring ? "filled" : "default"}
              color={exploring ? "yellow" : undefined}
              leftSection={<IconWand size="0.875rem" />}
              onClick={onToggleExplore}
            >
              {exploring ? t("Live.Explore.Exit") : t("Live.Explore")}
            </Button>
          </Group>
        </Group>

        {!hasLoadedEngine && (
          <Text size="xs" c="dimmed">
            {t("Live.NoEngine")}
          </Text>
        )}

        {status.status === "error" && status.message && (
          <Text size="xs" c="red" truncate>
            {status.message}
          </Text>
        )}
      </Stack>
    </Paper>
  );
}

export default LiveHeader;
