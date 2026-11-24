import 'server-only';
import { randomInt } from 'node:crypto';
import type { RandomSource } from './dice-notation';

export const secureRandomSource: RandomSource = { nextInt: randomInt };
