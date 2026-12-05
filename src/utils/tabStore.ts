import { createTreeStore, type TreeStore } from "@/state/store/tree";
import type { TreeState } from "@/utils/treeReducer";

const preparedStores = new Map<string, TreeStore>();

/**
 * Creates the tree store for a tab before its UI mounts, so background work
 * (for example the automatic game report) can update the same store instance.
 */
export function prepareTabStore(id: string, initial?: TreeState): TreeStore {
    const store = createTreeStore(id, initial);
    preparedStores.set(id, store);
    return store;
}

export function getPreparedTabStore(id: string): TreeStore | undefined {
    return preparedStores.get(id);
}
