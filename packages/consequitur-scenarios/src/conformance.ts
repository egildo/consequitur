// What a kit's kinds owe the engine, checked by playing a story through them (#6, §1). A handle, rule or law kind
// shares no object with a line, changes nothing it is handed, and reads nothing but its arguments. The check plays
// the steps twice; at each it previews and posts, compares what was handed in before and after, edits every handle,
// reading, change and preview it got back and verifies every line, and compares the preview with the post.

import { canonical, verify, schemaJson, diff, dryRun, emptyState, post, type EventLine, type Json, type LineDraft, type Policy, type Schema, type ThreadState } from 'consequitur';
import { playScenario, type Step } from './scenario.ts';

const NONCE = '0'.repeat(32);

/** Changes every object and list inside a value, in place: a line that shares one no longer matches its hash. */
function scribble(value: unknown, seen = new Set<object>()): void {
  if (typeof value !== 'object' || value === null || seen.has(value)) return;
  seen.add(value);
  for (const inner of Object.values(value)) scribble(inner, seen);
  if (Array.isArray(value)) value.push('§');
  else (value as Record<string, unknown>)['§'] = '§';
}

const said = (draft: LineDraft) => `"${draft.gist}" by ${draft.writer}`;
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** One play of the steps: what it found, and the thread it left. */
async function play(schema: Schema, steps: Step[], now: string, policy: Policy | undefined): Promise<{ problems: string[]; end: string }> {
  const problems: string[] = [];
  let state: ThreadState = emptyState(schema);
  const shape = canonical(schemaJson(schema));
  const played = await playScenario(
    steps,
    {
      lines: () => state.lines,
      async send(draft, confirmed) {
        const at = `At ${said(draft)}`;
        const given = canonical({ state, draft } as unknown as Json);
        const run = await dryRun(state, draft, schema, now, { policy, nonce: NONCE });
        const out = await post(state, draft, schema, now, { policy, nonce: NONCE, confirmed });
        if (canonical({ state, draft } as unknown as Json) !== given) problems.push(`${at}, the thread, its handles or the draft changed: a kind changed what it was handed.`);
        if (canonical(schemaJson(schema)) !== shape) problems.push(`${at}, the schema changed: a kind changed a binding or the schema it was handed.`);

        // a preview and a post agree: the post refuses as the preview did, or as the verdicts it found call for, or writes the same lines
        const broken = run.verdicts.some((v) => v.strength === 'refuse');
        const asks = run.verdicts.length > 0 && confirmed !== true;
        const expected = run.refusal?.code ?? (broken ? 'law' : asks ? 'unconfirmed' : undefined);
        const agree = out.refusal?.code === expected && canonical(out.added as unknown as Json) === canonical(expected ? [] : (run.added as unknown as Json));
        if (!agree) problems.push(`${at}, the preview and the post differ: a kind reads something besides its arguments.`);
        if (out.refusal) return out.refusal;
        // a post settles whatever goals and policy do, so what is left is a handle its kind did not make equal
        if (!out.reading.settled) problems.push(`${at}, the thread did not settle: a handle kind's answer does not make the handle equal.`);

        // the host keeps its own copy and edits all it was given back; no line may change with it
        const next = structuredClone(out.state);
        const changes = diff(state.handles, out.state.handles, schema.kit);
        scribble([out.state.handles, out.reading, changes, run.state.handles, run.reading, run.review]);
        const lines: EventLine[] = [...out.state.lines, ...run.added];
        for (const line of lines) {
          if (!(await verify(line))) {
            problems.push(`${at}, editing what the post or the preview returned changed the line "${line.gist}" ${line.id}: a kind shares an object with a line.`);
            break;
          }
        }
        state = next;
        return undefined;
      },
    },
    { nonce: NONCE },
  );
  if (played.failed) problems.push(`Step ${played.failed.index + 1} (${played.failed.step.gist}) did not play as written: ${played.failed.why}`);
  return { problems, end: canonical(state as unknown as Json) };
}

/**
 * Plays the steps on a new thread under the schema, twice, and says in English where a kind of its kit breaks what
 * the engine relies on: it changed what it was handed, shared an object with a line, read something besides its
 * arguments, or answered a difference and left it there. An empty list when none was seen. Never throws: a kind that throws is a problem too.
 */
export async function checkKit(schema: Schema, steps: Step[], now: string, options: { policy?: Policy } = {}): Promise<string[]> {
  try {
    const first = await play(schema, steps, now, options.policy);
    const second = await play(schema, steps, now, options.policy);
    const problems = [...new Set([...first.problems, ...second.problems])];
    if (first.end !== second.end) problems.push('Two plays of the same steps left different threads: a kind reads something besides its arguments.');
    return problems;
  } catch (error) {
    return [`A kind threw: ${message(error)}`];
  }
}
