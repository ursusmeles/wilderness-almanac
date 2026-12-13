import { writeFile } from 'node:fs/promises';
import { format } from 'prettier';
import { ANIMAL_RULES } from '../src/generation/animal-exploration.js';
import { MONSTER_RULES } from '../src/generation/monster-exploration.js';

// The engine's resolved activities include site-specific actions beyond the JSON snapshot.
const ids = (rows) => rows.map(({ id }) => id);
const snapshot = {
  animals: ids(ANIMAL_RULES.animals),
  animalActions: ids(ANIMAL_RULES.activities),
  monsterActions: ids(MONSTER_RULES.activities),
  traits: ids(MONSTER_RULES.adjectives),
  names: ids(MONSTER_RULES.names),
  numbers: ids(MONSTER_RULES.numbers),
};

await writeFile(
  new URL('../src/data/exploration-ids.json', import.meta.url),
  await format(JSON.stringify(snapshot), { parser: 'json' }),
);
