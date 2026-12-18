import { onBeforeUnmount, onMounted } from 'vue';

export type BackHandler = () => boolean | void | Promise<boolean | void>;

interface BackHandlerEntry {
  id: number;
  handler: BackHandler;
}

const handlerStack: BackHandlerEntry[] = [];
let nextId = 1;

/**
 * Registers a LIFO back-button handler and returns its unregister callback.
 */
export function registerBackHandler(handler: BackHandler): () => void {
  const id = nextId++;
  handlerStack.push({ id, handler });
  return () => {
    const idx = handlerStack.findIndex((entry) => entry.id === id);
    if (idx !== -1) {
      handlerStack.splice(idx, 1);
    }
  };
}

/**
 * Registers a back-button handler for the lifetime of the current Vue component.
 */
export function useBackHandler(handler: BackHandler): void {
  let unregister: (() => void) | null = null;
  onMounted(() => {
    unregister = registerBackHandler(handler);
  });
  onBeforeUnmount(() => {
    unregister?.();
    unregister = null;
  });
}

/**
 * Dispatches a back-button press to registered handlers from top of stack downward.
 * Stops at the first handler that returns anything other than `false`.
 */
export async function dispatchBackHandlers(): Promise<boolean> {
  const snapshot = [...handlerStack].reverse();
  for (const entry of snapshot) {
    if (!handlerStack.some((item) => item.id === entry.id)) continue;
    const result = await entry.handler();
    if (result !== false) {
      return true;
    }
  }
  return false;
}
