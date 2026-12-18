import { afterEach, describe, expect, it } from 'vitest';
import { dispatchBackHandlers, registerBackHandler } from '@/utils/backButton';

describe('backButton LIFO stack', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('dispatches handlers in LIFO order so top modal intercepts before route handler', async () => {
    const order: string[] = [];
    cleanups.push(
      registerBackHandler(() => {
        order.push('route');
        return true;
      })
    );
    cleanups.push(
      registerBackHandler(() => {
        order.push('modal');
        return true;
      })
    );

    const handled = await dispatchBackHandlers();
    expect(handled).toBe(true);
    expect(order).toEqual(['modal']);
  });

  it('restores lower handler when top handler unregisters', async () => {
    const order: string[] = [];
    cleanups.push(
      registerBackHandler(() => {
        order.push('route');
        return true;
      })
    );
    const unregisterModal = registerBackHandler(() => {
      order.push('modal');
      return true;
    });

    unregisterModal();

    const handled = await dispatchBackHandlers();
    expect(handled).toBe(true);
    expect(order).toEqual(['route']);
  });

  it('falls through when a handler returns false and awaits async handlers', async () => {
    const order: string[] = [];
    cleanups.push(
      registerBackHandler(async () => {
        await Promise.resolve();
        order.push('bottom-async');
        return true;
      })
    );
    cleanups.push(
      registerBackHandler(async () => {
        await Promise.resolve();
        order.push('top-pass');
        return false;
      })
    );

    const handled = await dispatchBackHandlers();
    expect(handled).toBe(true);
    expect(order).toEqual(['top-pass', 'bottom-async']);
  });

  it('returns false when stack is empty or all handlers return false', async () => {
    expect(await dispatchBackHandlers()).toBe(false);
    cleanups.push(registerBackHandler(() => false));
    expect(await dispatchBackHandlers()).toBe(false);
  });
});
