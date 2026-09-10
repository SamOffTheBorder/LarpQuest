/**
 * One-off script for task 6.4: prove the imported story is playable by
 * submitting and generating a real new turn against it, through the
 * unmodified live turn loop (openTurn -> createSubmission -> lockTurn ->
 * generateTurn), exactly as the app's own server actions/route do.
 *
 * Run with: `npx tsx scripts/play-turn.ts <owner-user-id> <story-id> <entity-id>`
 */

import { setGlobalDispatcher, Agent } from 'undici';
import { openTurn, createSubmission, lockTurn, generateTurn } from '../src/lib/engine/turns';

// Local Ollama generation against this story's full assembled context can
// take well over undici's default 5-minute headersTimeout on modest
// hardware — this is real model latency, not an engine bug, so the fix
// belongs in this diagnostic script's own fetch dispatcher, not in
// production gateway code.
setGlobalDispatcher(new Agent({ headersTimeout: 30 * 60 * 1000, bodyTimeout: 30 * 60 * 1000 }));

async function main(): Promise<void> {
  const [ownerId, storyId, entityId] = [process.argv[2], process.argv[3], process.argv[4]];
  if (ownerId === undefined || storyId === undefined || entityId === undefined) {
    console.error('Usage: npx tsx scripts/play-turn.ts <owner-user-id> <story-id> <entity-id>');
    process.exitCode = 1;
    return;
  }

  console.log('Opening turn...');
  const turn = await openTurn(storyId, ownerId);
  console.log(`Turn ${turn.id} opened, mode=${turn.mode}, status=${turn.status}`);

  console.log('Submitting an action for the entity...');
  await createSubmission(turn.id, ownerId, {
    content:
      'Sammy Uchiha wakes further in the hospital bed, still blind, and asks whoever is in the room a single question: is Rin still here.',
    entityId,
  });

  console.log('Locking the turn...');
  await lockTurn(turn.id, ownerId);

  console.log('Generating (this calls the real Ollama models — may take a while)...');
  const result = await generateTurn(turn.id, ownerId, (accumulated) => {
    process.stdout.write('.');
  });

  console.log('\n\n--- Generated chapter prose ---\n');
  console.log(result.prose.slice(0, 2000));
  console.log('\n--- end excerpt ---\n');
  console.log(`Chapter id: ${result.chapterId}`);
}

main().catch((error: unknown) => {
  console.error('\n', error);
  process.exitCode = 1;
});
