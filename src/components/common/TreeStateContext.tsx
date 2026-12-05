import { createContext, useState } from "react";
import { createTreeStore, type TreeStore } from "@/state/store/tree";
import { getPreparedTabStore } from "@/utils/tabStore";
import type { TreeState } from "@/utils/treeReducer";

export const TreeStateContext = createContext<TreeStore | null>(null);

export function TreeStateProvider({
  id,
  initial,
  children,
}: {
  id?: string;
  initial?: TreeState;
  children: React.ReactNode;
}) {
  const [store] = useState<TreeStore>(() => {
    if (id) {
      const prepared = getPreparedTabStore(id);
      if (prepared) return prepared;
    }
    return createTreeStore(id, initial);
  });

  return <TreeStateContext.Provider value={store}>{children}</TreeStateContext.Provider>;
}
