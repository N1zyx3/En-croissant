import {
  ActionIcon,
  Collapse,
  Divider,
  Group,
  ScrollArea,
  Stack,
  Text,
  Tooltip,
  useMantineTheme,
} from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import { atom, useAtom } from "jotai";
import { memo, useContext } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import MoveQualityIcon from "@/components/common/MoveQualityIcon";
import { TreeStateContext } from "@/components/common/TreeStateContext";
import {
  ADVANTAGE_ANNOTATION_ORDER,
  ANNOTATION_INFO,
  type Annotation,
  BASIC_ANNOTATION_ORDER,
  EXTRA_ANNOTATION_ORDER,
  getPrimaryAnnotation,
  isBasicAnnotation,
} from "@/utils/annotation";
import { getMoveQualityForAnnotation } from "@/utils/moveIcons";
import { getNodeAtPath } from "@/utils/treeReducer";
import AnnotationEditor from "./AnnotationEditor";

const SymbolButton = memo(function SymbolButton({
  curAnnotations,
  displayedAnnotation,
  annotation,
}: {
  curAnnotations: Annotation[];
  displayedAnnotation: Annotation;
  annotation: Annotation;
}) {
  const { t } = useTranslation();

  const store = useContext(TreeStateContext)!;
  const setAnnotation = useStore(store, (s) => s.setAnnotation);
  const { translationKey, name, color } = ANNOTATION_INFO[annotation];
  const isActive = curAnnotations.includes(annotation);
  const isDisplayed = displayedAnnotation === annotation;
  const theme = useMantineTheme();
  const moveQuality = getMoveQualityForAnnotation(annotation);

  return (
    <Tooltip label={translationKey ? t(`Annotate.${translationKey}`) : name} position="bottom">
      <ActionIcon
        onClick={() => setAnnotation(annotation)}
        variant={
          moveQuality ? "transparent" : isDisplayed ? "filled" : isActive ? "light" : "default"
        }
        color={isBasicAnnotation(annotation) ? color : theme.primaryColor}
        p={moveQuality ? 0 : undefined}
        style={
          moveQuality
            ? {
                opacity: isActive ? 1 : 0.55,
                borderRadius: "50%",
                boxShadow: isDisplayed
                  ? `0 0 0 2px var(--mantine-color-${isBasicAnnotation(annotation) ? color : theme.primaryColor}-6)`
                  : undefined,
              }
            : undefined
        }
      >
        {moveQuality ? (
          <MoveQualityIcon quality={moveQuality} alt={annotation} w="100%" h="100%" />
        ) : (
          <Text>{annotation}</Text>
        )}
      </ActionIcon>
    </Tooltip>
  );
});

const showMoreSymbolsAtom = atom(false);

function AnnotationPanel() {
  const store = useContext(TreeStateContext)!;
  const root = useStore(store, (s) => s.root);
  const position = useStore(store, (s) => s.position);
  const currentNode = getNodeAtPath(root, position);
  const displayedAnnotation = getPrimaryAnnotation(currentNode.annotations);
  const [showMoreSymbols, setShowMoreSymbols] = useAtom(showMoreSymbolsAtom);

  return (
    <Stack h="100%" gap={0} py="sm">
      <Stack gap={0}>
        <Group grow px="sm">
          {BASIC_ANNOTATION_ORDER.map((annotation) => {
            return (
              <SymbolButton
                key={annotation}
                curAnnotations={currentNode.annotations}
                displayedAnnotation={displayedAnnotation}
                annotation={annotation}
              />
            );
          })}
        </Group>
        <Divider
          label={
            <ActionIcon
              mx="auto"
              onClick={() => setShowMoreSymbols(!showMoreSymbols)}
              color="dimmed"
              style={{
                transition: "transform 0.2s",
                transform: showMoreSymbols ? "rotate(180deg)" : "rotate(0deg)",
              }}
            >
              <IconChevronDown size="1rem" />
            </ActionIcon>
          }
        />
      </Stack>

      <Collapse expanded={showMoreSymbols} px="sm">
        <Stack mb="md">
          <Group grow>
            {ADVANTAGE_ANNOTATION_ORDER.map((annotation) => (
              <SymbolButton
                key={annotation}
                curAnnotations={currentNode.annotations}
                displayedAnnotation={displayedAnnotation}
                annotation={annotation}
              />
            ))}
          </Group>
          <Group grow>
            {EXTRA_ANNOTATION_ORDER.map((annotation) => (
              <SymbolButton
                key={annotation}
                curAnnotations={currentNode.annotations}
                displayedAnnotation={displayedAnnotation}
                annotation={annotation}
              />
            ))}
          </Group>
        </Stack>
      </Collapse>

      <ScrollArea offsetScrollbars pl="sm">
        <AnnotationEditor />
      </ScrollArea>
    </Stack>
  );
}

export default AnnotationPanel;
