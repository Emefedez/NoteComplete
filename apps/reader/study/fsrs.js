/**
 * Dependency-free FSRS-6 (Free Spaced Repetition Scheduler) engine for NoteComplete flashcards.
 * Ratings: 1 = Again, 2 = Hard, 3 = Good, 4 = Easy.
 */

export const Rating = Object.freeze({ Again: 1, Hard: 2, Good: 3, Easy: 4 });

// Default FSRS-6 21-parameter weight vector
export const FSRS6_DEFAULT_WEIGHTS = Object.freeze([
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666,
  0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658,
  0.1542,
]);

export function createCard(nowMs = Date.now()) {
  return {
    due: nowMs,
    stability: 0,
    difficulty: 0,
    reps: 0,
    lapses: 0,
    lastReview: null,
    state: 'new', // 'new' | 'learning' | 'review' | 'relearning'
  };
}

export function retrievability(elapsedDays, stability, w = FSRS6_DEFAULT_WEIGHTS) {
  if (stability <= 0) return 0;
  const decay = -w[20];
  const factor = Math.pow(0.9, 1 / decay) - 1;
  return Math.pow(1 + factor * (Math.max(0, elapsedDays) / stability), decay);
}

function nextIntervalDays(stability, targetRetention, w) {
  const decay = -w[20];
  const factor = Math.pow(0.9, 1 / decay) - 1;
  const raw = (stability / factor) * (Math.pow(targetRetention, 1 / decay) - 1);
  return Math.max(1, Math.round(raw));
}

function clampDifficulty(d) {
  return Math.min(10, Math.max(1, d));
}

function initDifficulty(rating, w) {
  return clampDifficulty(w[4] - Math.exp(w[5] * (rating - 1)) + 1);
}

function initStability(rating, w) {
  return Math.max(0.1, w[rating - 1]);
}

function nextDifficulty(d, rating, w) {
  const delta = -w[6] * (rating - 3);
  const nextD = d + delta * ((10 - d) / 9);
  // Mean reversion toward D0(Easy)
  const d0Easy = initDifficulty(Rating.Easy, w);
  return clampDifficulty(w[7] * d0Easy + (1 - w[7]) * nextD);
}

function stabilityAfterRecall(d, s, r, rating, w) {
  const hardPenalty = rating === Rating.Hard ? w[15] : 1;
  const easyBonus = rating === Rating.Easy ? w[16] : 1;
  return (
    s *
    (1 +
      Math.exp(w[8]) *
        (11 - d) *
        Math.pow(s, -w[9]) *
        (Math.exp((1 - r) * w[10]) - 1) *
        hardPenalty *
        easyBonus)
  );
}

function stabilityAfterForgetting(d, s, r, w) {
  return Math.max(
    0.1,
    Math.min(
      s,
      w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - r) * w[14])
    )
  );
}

/**
 * Schedule the next review for `card` given `rating` (1..4).
 */
export function scheduleCard(card, rating, { nowMs = Date.now(), targetRetention = 0.9, weights = FSRS6_DEFAULT_WEIGHTS } = {}) {
  const DAY_MS = 86_400_000;
  const elapsedDays = card.lastReview != null ? Math.max(0, (nowMs - card.lastReview) / DAY_MS) : 0;

  let stability, difficulty, state, intervalDays;
  let lapses = card.lapses || 0;
  const reps = (card.reps || 0) + 1;

  if (card.state === 'new' || card.stability <= 0) {
    stability = initStability(rating, weights);
    difficulty = initDifficulty(rating, weights);
    if (rating === Rating.Again) {
      state = 'learning';
      intervalDays = 0; // 10 min retry
    } else {
      state = 'review';
      intervalDays = nextIntervalDays(stability, targetRetention, weights);
    }
  } else {
    const r = retrievability(elapsedDays, card.stability, weights);
    difficulty = nextDifficulty(card.difficulty, rating, weights);
    if (rating === Rating.Again) {
      lapses++;
      stability = stabilityAfterForgetting(difficulty, card.stability, r, weights);
      state = 'relearning';
      intervalDays = 0;
    } else {
      stability = stabilityAfterRecall(difficulty, card.stability, r, rating, weights);
      state = 'review';
      intervalDays = nextIntervalDays(stability, targetRetention, weights);
    }
  }

  const due = intervalDays === 0 ? nowMs + 10 * 60_000 : nowMs + intervalDays * DAY_MS;
  return {
    card: {
      due,
      stability: Number(stability.toFixed(4)),
      difficulty: Number(difficulty.toFixed(4)),
      reps,
      lapses,
      lastReview: nowMs,
      state,
    },
    intervalDays,
  };
}
