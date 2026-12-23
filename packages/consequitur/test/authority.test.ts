// What an authority promises between evaluations (#7). Two hosts built differently keep the whole list, and for every
// check there is a host, broken on purpose, that fails it: a check nobody can fail would say nothing.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkAuthority, type Authority, type Fixture, type Reply } from '../examples/checks.ts';
import { APPROVE, COMMENT, fresh, host, opened, schema } from '../examples/host.ts';
import { serialHost } from '../examples/serial-host.ts';
import { emptyState, post, type LineDraft, type ThreadState } from '../src/index.ts';
import { playScenario, readScenarios } from 'consequitur-scenarios';

const SUBMIT: LineDraft = { gist: 'submit', writer: 'user::aconti', payload: { title: 'Le biblioteche civiche nel 2030', version: 'v1', authors: ['aconti'], editor: 'drusso' } };

/** The thread a scenario leaves before one of its steps. */
async function before(id: string, label: string): Promise<ThreadState> {
  const { steps } = readScenarios(readFileSync(new URL('../../../cases/editorial-review/scenarios.json', import.meta.url), 'utf8')).find((s) => s.steps.some((step) => step.label === label) && s.id === id)!;
  let state = emptyState(schema);
  await playScenario(steps.slice(0, steps.findIndex((s) => s.label === label)), {
    lines: () => state.lines,
    async send(draft) {
      const out = await post(state, draft, schema, '2026-10-02T10:00:00.000Z');
      state = out.state;
      return out.refusal;
    },
  });
  return state;
}

const LATE = readScenarios(readFileSync(new URL('../../../cases/editorial-review/scenarios.json', import.meta.url), 'utf8')).find((s) => s.steps.some((step) => step.label === 'too-late'))!.id;

const FIXTURE: Fixture = {
  schema,
  start: await opened(),
  decision: APPROVE,
  note: COMMENT,
  stranger: 'user::bgalli',
  openings: [SUBMIT, { ...SUBMIT, payload: { ...SUBMIT.payload, title: 'Un altro titolo' } }],
  now: '2026-10-02T10:20:00.000Z',
  late: { start: await before(LATE, 'passed'), draft: { gist: 'revision', writer: 'user::aconti', payload: { version: 'v2' } }, now: '2026-10-02T14:59:00.000Z', after: '2026-10-02T15:01:00.000Z' },
};

/** host.ts, as the checks meet it. */
const conditional = (options: Parameters<typeof host>[1] = {}) => (start: ThreadState): Authority => {
  let h = host(fresh(start), options);
  let stop: number | undefined;
  return {
    async preview(draft, now) {
      const shown = await h.preview(draft, now);
      return shown.ref === undefined ? { refused: shown.refusal.code } : { ref: shown.ref };
    },
    async submit(request, ref, writer, now): Promise<Reply> {
      const told = await h.submit(request, ref, writer, now, { stop });
      if ('committed' in told) return { head: told.head };
      if ('before' in told) return { head: told.before.head };
      return 'refused' in told ? { refused: told.refused } : 'conflict' in told ? { refused: 'conflict' } : { unknown: true };
    },
    read: async () => h.stored,
    async restart() {
      h = h.restarted();
      stop = undefined;
    },
    stopAfter: (writes) => void (stop = writes),
  };
};
const serial = (options: { oneAtATime?: boolean } = {}) => (start: ThreadState) => serialHost(schema, start, options);

describe('a sound host keeps every promise', () => {
  it.each([
    ['writes when the head has not moved', conditional()],
    ['takes one request at a time', serial()],
  ])('%s', async (_name, open) => {
    const done = await checkAuthority(open, FIXTURE);
    expect(done.filter((c) => c.result !== 'holds')).toEqual([]);
    expect(done).toHaveLength(12);
  });

  it('what a host or a fixture does not give is not checked, and says so', async () => {
    const { late: _late, ...fixture } = FIXTURE;
    const done = await checkAuthority((start) => ({ ...serial()(start), stopAfter: undefined }), fixture);
    expect(done.filter((c) => c.result !== 'holds').map((c) => [c.result, c.why])).toEqual([
      ['not checked', 'The fixture has no draft that comes too late.'],
      ['not checked', 'The host gives no way to stop it.'],
      ['not checked', 'The host gives no way to stop it.'],
    ]);
  });
});

/** The serial host with one entry point changed. */
const altered = (change: (host: Authority, drafts: Map<string, LineDraft>) => Partial<Authority>) => (start: ThreadState): Authority => {
  const sound = serial()(start);
  const drafts = new Map<string, LineDraft>();
  const inner: Authority = {
    ...sound,
    async preview(draft, now) {
      const shown = await sound.preview(draft, now);
      if ('ref' in shown) drafts.set(shown.ref, draft);
      return shown;
    },
  };
  return { ...inner, ...change(inner, drafts) };
};
const remembering = (keyOf: (request: string, ref: string, writer: string, drafts: Map<string, LineDraft>) => string) =>
  altered((h, drafts) => {
    const told = new Map<string, Reply>();
    return {
      async submit(request, ref, writer, now) {
        const key = keyOf(request, ref, writer, drafts);
        const reply = told.get(key) ?? (await h.submit(request, ref, writer, now));
        if ('head' in reply) told.set(key, reply);
        return reply;
      },
    };
  });

const BROKEN: Array<[string, (start: ThreadState) => Authority]> = [
  ['writes whether or not the head moved', conditional({ conditionalWrite: false })],
  ['keeps no record of requests', conditional({ record: false })],
  ['shows each line as it is written', conditional({ headLast: false })],
  ['is meant to take one request at a time, and does not', serial({ oneAtATime: false })],
  ['reviews again by itself when the thread has moved', altered((h, drafts) => ({
    async submit(request, ref, writer, now) {
      const reply = await h.submit(request, ref, writer, now);
      if (!('refused' in reply) || reply.refused !== 'stale-review') return reply;
      const shown = await h.preview(drafts.get(ref)!, now);
      return 'ref' in shown ? h.submit(request, shown.ref, writer, now) : shown;
    },
  }))],
  ['judges by the clock of the preview', altered((h) => {
    const at = new Map<string, string>();
    return {
      async preview(draft, now) {
        const shown = await h.preview(draft, now);
        if ('ref' in shown) at.set(shown.ref, now);
        return shown;
      },
      submit: (request, ref, writer, now) => h.submit(request, ref, writer, at.get(ref) ?? now),
    };
  })],
  ['remembers a request by its name alone', remembering((request) => request)],
  ['remembers a request by what it says', remembering((_request, ref, writer, drafts) => JSON.stringify([writer, drafts.get(ref)]))],
  ['gives readers handles of before', (start) => {
    const sound = serial()(start);
    return { ...sound, read: async () => ({ lines: (await sound.read()).lines, handles: start.handles }) };
  }],
];

/** Which of two requests sent at once is answered first is nobody's promise, so a snapshot says only that the answers differ. */
const unordered = (why: string) => why.replace(/told \{.*\} and \{.*\}\.$/, 'told two different things.');

describe('a broken host is found out', async () => {
  const failed = new Map(await Promise.all(BROKEN.map(async ([name, open]) => [name, (await checkAuthority(open, FIXTURE)).filter((c) => c.result === 'fails').map((c) => `${c.check}: ${unordered(c.why!)}`)] as const)));

  it.each(BROKEN.map(([name]) => name))('one that %s', (name) => {
    expect(failed.get(name)).toMatchSnapshot();
    expect(failed.get(name)).not.toEqual([]);
  });

  it('every check is failed by one of them', async () => {
    const all = (await checkAuthority(serial(), FIXTURE)).map((c) => c.check);
    const found = new Set([...failed.values()].flat().map((f) => f.split(': ')[0]));
    expect(all.filter((check) => !found.has(check))).toEqual([]);
    const page = readFileSync(new URL('../../../docs/how-to/commit-a-reviewed-decision.md', import.meta.url), 'utf8');
    expect(all.filter((check) => !page.includes(`| ${check} |`))).toEqual([]);
  });
});
