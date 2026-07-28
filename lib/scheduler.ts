export type Rating = 'again' | 'hard' | 'good' | 'easy';

export type GeneratedCard = { front: string; back: string };

export type Flashcard = {
  id: string;
  front: string;
  back: string;
  dueAt: string;
  step: number;
  intervalDays: number;
  ease: number;
  reviews: number;
};

const LEARNING_STEPS_MIN = [5, 10, 20] as const;
const MIN_EASE = 1.3;

function uid(): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  if (g.crypto && typeof g.crypto.randomUUID === 'function') {
    return g.crypto.randomUUID();
  }
  return 'c-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

export function createFlashcards(cards: GeneratedCard[], now: Date = new Date()): Flashcard[] {
  return cards.map((c) => ({
    id: uid(),
    front: c.front,
    back: c.back,
    dueAt: now.toISOString(),
    step: 0,
    intervalDays: 0,
    ease: 2.5,
    reviews: 0,
  }));
}

export function isDue(card: Flashcard, now: Date = new Date()): boolean {
  return new Date(card.dueAt).getTime() <= now.getTime();
}

export function reviewCard(card: Flashcard, rating: Rating, now: Date = new Date()): Flashcard {
  const next: Flashcard = { ...card, reviews: card.reviews + 1 };
  const inLearning = card.reviews === 0 || card.step < LEARNING_STEPS_MIN.length;
  const curStep = card.step < LEARNING_STEPS_MIN.length ? card.step : LEARNING_STEPS_MIN.length - 1;

  switch (rating) {
    case 'again': {
      next.ease = Math.max(MIN_EASE, card.ease - 0.2);
      next.step = 0;
      next.dueAt = addMinutes(now, LEARNING_STEPS_MIN[0]).toISOString();
      break;
    }
    case 'hard': {
      if (inLearning) {
        next.step = curStep;
        next.dueAt = addMinutes(now, LEARNING_STEPS_MIN[curStep]).toISOString();
      } else {
        next.intervalDays = Math.max(1, card.intervalDays * 1.2);
        next.dueAt = addDays(now, next.intervalDays).toISOString();
        next.step = LEARNING_STEPS_MIN.length;
      }
      break;
    }
    case 'good': {
      if (inLearning && curStep < LEARNING_STEPS_MIN.length - 1) {
        next.step = curStep + 1;
        next.dueAt = addMinutes(now, LEARNING_STEPS_MIN[next.step]).toISOString();
      } else {
        const base = card.intervalDays > 0 ? card.intervalDays : 1;
        next.intervalDays = Math.max(1, base * card.ease);
        next.dueAt = addDays(now, next.intervalDays).toISOString();
        next.step = LEARNING_STEPS_MIN.length;
      }
      break;
    }
    case 'easy': {
      next.ease = card.ease + 0.15;
      const base = card.intervalDays > 0 ? card.intervalDays : 1;
      next.intervalDays = Math.max(2, base * card.ease * 1.3);
      next.dueAt = addDays(now, next.intervalDays).toISOString();
      next.step = LEARNING_STEPS_MIN.length;
      break;
    }
  }
  return next;
}

export const LEARNING_STEPS = LEARNING_STEPS_MIN;
