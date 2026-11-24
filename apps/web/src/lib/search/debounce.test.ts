import { afterEach, describe, expect, it, vi } from 'vitest';
import { counterForQuery, scheduleHighlight, SEARCH_DEBOUNCE_MS } from './debounce';

afterEach(() => vi.useRealTimers());
describe('highlight scheduling', () => {
  it('scans once after rapid typing', () => {
    vi.useFakeTimers();
    const scan = vi.fn();
    const clear = vi.fn();
    scheduleHighlight('a', false, scan, clear)();
    scheduleHighlight('ab', false, scan, clear)();
    scheduleHighlight('abc', false, scan, clear);
    expect(scan).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    expect(scan).toHaveBeenCalledTimes(1);
  });
  it('clears without scanning for an empty query', () => {
    const scan = vi.fn();
    const clear = vi.fn();
    scheduleHighlight('', false, scan, clear);
    expect(clear).toHaveBeenCalledOnce();
    expect(scan).not.toHaveBeenCalled();
  });
  it('scans the arrival immediately', () => {
    const scan = vi.fn();
    scheduleHighlight('harbor', true, scan, vi.fn());
    expect(scan).toHaveBeenCalledOnce();
  });
  it('exposes no old count while a replacement scan is pending, including a return to the old query', () => {
    vi.useFakeTimers();
    let counter = { query: 'harbor', current: 1, total: 2 };
    counter = counterForQuery(counter, 'tide');
    const cancel = scheduleHighlight('tide', false, () => { counter = { query: 'tide', current: 1, total: 3 }; }, vi.fn());
    expect(counterForQuery(counter, 'tide')).toEqual({ query: 'tide', current: 0, total: 0 });
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
    expect(counter.total).toBe(0);
    cancel();
    counter = counterForQuery(counter, 'harbor');
    scheduleHighlight('harbor', false, () => { counter = { query: 'harbor', current: 1, total: 2 }; }, vi.fn());
    expect(counter.total).toBe(0);
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    expect(counter).toEqual({ query: 'harbor', current: 1, total: 2 });
  });
});
