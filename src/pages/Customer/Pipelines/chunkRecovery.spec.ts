import { describe, expect, it, vi } from 'vitest';
import { recoverFromChunkFailure } from './chunkRecovery';

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe('recoverFromChunkFailure', () => {
  it('recarrega na primeira falha e não entra em laço', () => {
    const storage = memory(); const reload = vi.fn();
    expect(recoverFromChunkFailure(storage, reload, 1_000_000)).toBe(true);
    expect(recoverFromChunkFailure(storage, reload, 1_010_000)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(recoverFromChunkFailure(storage, reload, 1_070_000)).toBe(true);
  });
  it('não recarrega se o armazenamento falhar', () => {
    const reload = vi.fn();
    expect(recoverFromChunkFailure({ getItem: () => { throw new Error('x'); }, setItem: () => undefined }, reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
