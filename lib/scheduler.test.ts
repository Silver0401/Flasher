import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFlashcards, reviewCard, isDue, type Flashcard } from './scheduler.ts';

const NOW = new Date('2026-01-01T00:00:00Z');

function mkCard(overrides: Partial<Flashcard> = {}): Flashcard {
  return {
    id: 'x',
    front: 'f',
    back: 'b',
    dueAt: NOW.toISOString(),
    step: 0,
    intervalDays: 0,
    ease: 2.5,
    reviews: 0,
    ...overrides,
  };
}

test('createFlashcards genera tarjetas vencidas inmediatamente', () => {
  const cards = createFlashcards([{ front: 'a', back: 'b' }], NOW);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].step, 0);
  assert.equal(cards[0].reviews, 0);
  assert.equal(isDue(cards[0], NOW), true);
  assert.ok(cards[0].id.length > 0);
});

test('good avanza 5 -> 10 -> 20 y luego gradúa a días', () => {
  let c = mkCard();
  c = reviewCard(c, 'good', NOW);
  assert.equal(c.step, 1, 'pasa a step 1 (10m)');
  assert.equal(c.dueAt, new Date('2026-01-01T00:10:00Z').toISOString());

  c = reviewCard(c, 'good', new Date('2026-01-01T00:10:00Z'));
  assert.equal(c.step, 2, 'pasa a step 2 (20m)');
  assert.equal(c.dueAt, new Date('2026-01-01T00:30:00Z').toISOString());

  c = reviewCard(c, 'good', new Date('2026-01-01T00:30:00Z'));
  assert.equal(c.step, 3, 'graduada: step = LEARNING_STEPS.length');
  assert.ok(c.intervalDays >= 1, 'intervalDays >= 1 tras graduar');
  assert.ok(new Date(c.dueAt).getTime() > new Date('2026-01-01T00:30:00Z').getTime());
  assert.equal(c.reviews, 3);
});

test('again reinicia a 5 minutos', () => {
  let c = mkCard({ step: 2, reviews: 2 });
  c = reviewCard(c, 'again', NOW);
  assert.equal(c.step, 0);
  assert.equal(c.dueAt, new Date('2026-01-01T00:05:00Z').toISOString());
  assert.ok(c.ease < 2.5, 'ease baja');
  assert.equal(c.reviews, 3);
});

test('easy gradúa con intervalo mayor y sube ease', () => {
  let c = mkCard();
  const before = c.ease;
  c = reviewCard(c, 'easy', NOW);
  assert.equal(c.step, 3, 'graduada');
  assert.ok(c.intervalDays >= 2);
  assert.ok(c.ease > before, 'ease sube');
});

test('hard en learning repite el paso actual', () => {
  let c = mkCard({ step: 1, reviews: 1 });
  c = reviewCard(c, 'hard', NOW);
  assert.equal(c.step, 1, 'mantiene step');
  assert.equal(c.dueAt, new Date('2026-01-01T00:10:00Z').toISOString());
});

test('isDue respeta el tiempo', () => {
  const c = mkCard({ dueAt: new Date('2026-01-01T00:05:00Z').toISOString() });
  assert.equal(isDue(c, new Date('2026-01-01T00:04:00Z')), false);
  assert.equal(isDue(c, new Date('2026-01-01T00:05:00Z')), true);
  assert.equal(isDue(c, new Date('2026-01-01T00:06:00Z')), true);
});
