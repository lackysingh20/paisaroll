/**
 * A sheet that opens while another leaves waits for it (leavingSheets.ts). If a leave never
 * finishes, e.g. its exit animation never reports its end, every later sheet would wait forever:
 * the suspected cause of "plan-inputs-changed not visible" after a successful save (iOS nightly
 * 51361739557 J15; Android 51536706842, J7 invite once and Screens level up). So a leave is
 * released after a safety timeout, with a warning.
 */
type Module = typeof import('../src/leavingSheets');

/** A fresh copy: the module keeps its count of leaving sheets at module level. */
function load(): Module {
  let m!: Module;
  jest.isolateModules(() => {
    m = jest.requireActual<Module>('../src/leavingSheets');
  });
  return m;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('leaving sheets', () => {
  it('opens the next sheet once the leaving one is gone', () => {
    const { sheetLeaving, whenSheetsGone } = load();
    const gone = sheetLeaving();
    const open = jest.fn();
    whenSheetsGone(open);
    expect(open).not.toHaveBeenCalled();
    gone();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('a leave that never finishes is released after the safety timeout, with a warning', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { sheetLeaving, whenSheetsGone, SHEET_LEAVE_TIMEOUT_MS } = load();
    sheetLeaving(); // its end never comes
    const open = jest.fn();
    whenSheetsGone(open);
    jest.advanceTimersByTime(SHEET_LEAVE_TIMEOUT_MS - 1);
    expect(open).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(open).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('sheet_leave_timeout'));
  });

  it('a late end after the timeout counts once: the next leaving sheet still holds others back', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { sheetLeaving, whenSheetsGone, SHEET_LEAVE_TIMEOUT_MS } = load();
    const late = sheetLeaving();
    jest.advanceTimersByTime(SHEET_LEAVE_TIMEOUT_MS);
    late(); // arrives after the release: ignored
    sheetLeaving(); // a new sheet starts leaving
    const open = jest.fn();
    whenSheetsGone(open);
    expect(open).not.toHaveBeenCalled();
  });

  it('a leave that ends in time leaves no timer behind and warns nothing', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { sheetLeaving, SHEET_LEAVE_TIMEOUT_MS } = load();
    sheetLeaving()();
    jest.advanceTimersByTime(SHEET_LEAVE_TIMEOUT_MS * 2);
    expect(warn).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });
});
