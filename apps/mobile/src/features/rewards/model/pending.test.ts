import { pendingCoins, predictionMismatches, predictToday } from './pending';

const streak = {
  current: 3,
  best: 5,
  freezesHeld: 0,
  todayLogged: false,
  lastLoggedDay: '2026-12-09',
};

// offline-sync.md §10 (the guess itself is PROPOSED): the engine's rules, for today only.
describe('predictToday', () => {
  it('guesses nothing when the phone has nothing new for today', () => {
    expect(predictToday({ streak, loggedToday: false, noSpendToday: false })).toEqual({
      coins: 0,
      streak: 3,
    });
  });

  it('guesses nothing once the server has today', () => {
    const logged = { ...streak, todayLogged: true, current: 4 };
    expect(predictToday({ streak: logged, loggedToday: true, noSpendToday: true })).toEqual({
      coins: 0,
      streak: 4,
    });
  });

  it('a spend today extends the streak; the 7th day earns the week reward', () => {
    expect(predictToday({ streak, loggedToday: true, noSpendToday: false })).toEqual({
      coins: 0,
      streak: 4,
    });
    const six = { ...streak, current: 6 };
    expect(predictToday({ streak: six, loggedToday: true, noSpendToday: false })).toEqual({
      coins: 20,
      streak: 7,
    });
  });

  it('"No spend today" earns its coins too', () => {
    const six = { ...streak, current: 6 };
    expect(predictToday({ streak: six, loggedToday: true, noSpendToday: true }).coins).toBe(25);
  });
});

describe('pendingCoins', () => {
  it('adds the server’s held coins to the phone’s guess', () => {
    expect(pendingCoins(undefined, 0)).toBe(0);
    expect(pendingCoins(100, 0)).toBe(100);
    expect(pendingCoins(100, 25)).toBe(125);
  });
});

// offline-sync.md §10: mismatches are counted to find rule drift; only which value, never values.
describe('predictionMismatches', () => {
  const guess = { coins: 25, streak: 7 };
  it('is empty when the server agrees', () => {
    expect(
      predictionMismatches({ guess, coinsBefore: 120, coinsAfter: 145, streakAfter: 7 }),
    ).toEqual([]);
  });

  it('names the coins and the streak when they differ', () => {
    expect(
      predictionMismatches({ guess, coinsBefore: 120, coinsAfter: 125, streakAfter: 1 }),
    ).toEqual(['coins', 'streak']);
  });
});
