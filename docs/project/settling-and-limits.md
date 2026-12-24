# How far a post runs, and what it cannot hold

An investigation asked for by [the road to 0.9](next.md), 24 December 2026. It changes nothing. Run it with `node scripts/settling.mjs`.

**The bound on settling cuts off threads that would settle, and the larger constant proposed for it does too.** A bound that holds multiplies goals by policy entries. A loop that watches what it answers needs none.

## The bound

A post settles in rounds. Each round answers every difference between the thread and the handles, and lets one goal write its outcome. The loop stops after G + 2 rounds, where G is the goals that have not fired. [The decision](../explanation/decisions/goals-fire-in-thread-order.md) says only a faulty handle kind can reach that.

It is not so. A goal may wait for a record, and the record is written one round after the outcome that caused it. A policy entry may leave a value alone until another value changes, and so hold back a difference for a round.

| Goals, G | Policy entries, P | Rounds needed | G + 2, today | 2G + P + 2, [proposed](review-0.8-findings.md) | (G + 1)(P + 1) + G |
|---|---|---|---|---|---|
| 1 | 0 | 2 | 3 | 4 | 3 |
| 2 | 0 | 4 | 4 | 6 | 5 |
| 3 | 0 | 6 | **5** | 8 | 7 |
| 1 | 4 | 6 | **3** | 8 | 11 |
| 4 | 4 | 16 | **6** | **14** | 29 |
| 6 | 7 | 33 | **8** | **21** | 62 |

A bound in bold is too small: the thread needs more rounds than it allows. The law `settles` then refuses a line that would have settled. Without the law the post pauses, and the next one goes on.

### Why it ends

Take the rounds between one outcome and the next.

1. No goal writes a line there, and a record states nothing. So what the thread expects does not move.
2. A sound handle kind makes the handle equal to what is expected, for each part it answers. A part answered once does not differ again.
3. A round that answers only handles therefore needs a part that a policy entry was holding back. An entry lets go when a value it reads leaves the value it names. That value now agrees with the thread and does not go back, so an entry lets go once.

So there are at most P + 1 such rounds in each stretch, G + 1 stretches and G outcomes: **(G + 1)(P + 1) + G + W**. W is the warnings the post writes, in a schema that names a `warning` record: one for each goal and lost node. A round may write a warning and nothing else. With one goal and eight lost nodes, each found only once the warning before it is written, a post needed eight rounds. Today's bound is three. The table has no warnings in it.

The argument also says what a sound thread looks like. Note the handle parts that differ when a stretch begins, those a policy leaves included. Within the stretch no other part comes to differ, and each is answered once. So **a part that comes back, or that was not there, is a fault**: its kind does not cure the difference it answers, or makes new ones. A loop that watched for both would need no number, since the parts noted are finite, and would never cut off a sound kind. Watching only for a part that comes back is not enough: a kind that names a new key at every round would run for ever.

### What to decide

Changing the bound changes what a post writes: a line that `settles` refuses today would be taken, and a thread that pauses would go on. Stored lines read the same. Two tests hold the present formula. I recommend the loop that notes the parts, with (G + 1)(P + 1) + G + W as the figure to test it against.

## How deep a payload may nest

There is no limit, so the reader's stack is the limit. On Node 25 with its usual stack:

| | 100 deep | 1,000 | 3,000 | 10,000 |
|---|---|---|---|---|
| A goal's `when`, `not` inside `not` | taken | taken | **throws a `RangeError`** | refused |
| A comment holding lists in lists | taken | taken | refused | refused |

So one request of a few kilobytes makes `post` throw where it promises a refusal. A line just below the limit is stored for good, and whether a reader can read it depends on that reader's stack.

The remedy is one documented depth, asked of a draft in `admit`, and of a schema and a policy when they are read. It must not be asked of stored lines, which would make a thread unreadable. It refuses input that was taken, so it goes with a release that moves the second number.

## A key named `__proto__`

A fill lets its writer choose a key. `{ "key": "__proto__", "value": 1 }` is taken, and the value never reaches the handle, because assigning to that name does not make a property. The thread then never settles, and every later line by anybody adds two records of a change that did not happen. A schema whose law `settles` is at strength `refuse` refuses the fill, for a reason that does not name the key.

Two remedies, with different costs:

- **Define the key as an own property**, in the value handle and in `resolvePayload`. New and old threads then settle. An old thread that holds such a line reads differently from today, though what it reads today is wrong for everybody.
- **Refuse the key in `admit` of a fill.** Nothing stored changes, and a thread that already holds one stays unsettled.

The second is safe under [the promise](../../CHANGELOG.md#what-a-version-number-says) as it stands. The first needs the owner's word, or the second [edition](../reference/schema.md#the-edition).
