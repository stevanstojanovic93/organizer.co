import { printInFrame } from './print-bills';

jest.mock('expo-print', () => ({}));
jest.mock('expo-sharing', () => ({}));

function fakeDocument() {
  const listeners: Record<string, () => void> = {};
  const target = {
    document: { title: '' },
    focus: jest.fn(),
    print: jest.fn(),
    addEventListener: (name: string, listener: () => void) => { listeners[name] = listener; },
  };
  const frame = {
    style: { cssText: '' }, srcdoc: '', onload: null as null | (() => void),
    contentWindow: target, setAttribute: jest.fn(), remove: jest.fn(),
  };
  const doc = { createElement: () => frame, body: { appendChild: jest.fn() } };
  return { doc, frame, target, listeners };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('the print frame stays until the browser reports printing finished', async () => {
  const { doc, frame, target, listeners } = fakeDocument();
  const done = printInFrame('<p>bill</p>', 'Racun', doc as unknown as Document);
  frame.onload?.();
  expect(target.print).toHaveBeenCalled();
  jest.advanceTimersByTime(5000);
  expect(frame.remove).not.toHaveBeenCalled();
  listeners.afterprint?.();
  await done;
  expect(frame.remove).toHaveBeenCalled();
});

test('the print frame is removed by a fallback when afterprint never fires', async () => {
  const { doc, frame } = fakeDocument();
  const done = printInFrame('<p>bill</p>', 'Racun', doc as unknown as Document);
  frame.onload?.();
  jest.advanceTimersByTime(60_000);
  await done;
  expect(frame.remove).toHaveBeenCalled();
});
