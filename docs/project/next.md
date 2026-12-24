# The road to 0.9

After [0.8.0](../../CHANGELOG.md#080--2026-12-24). The aim is that a schema author can predict which values a decision depends on, whether they can still change and what happens if one is missing. Keep the six packages and the line format.

**The engine's part is built and not released.** [The changelog](../../CHANGELOG.md#unreleased) lists it. Of [the review after 0.8](review-after-0.8.md):

- References are [read one way](../explanation/decisions/references-are-read-one-way.md), for every schema. Nobody else has threads yet, so nothing is kept for old readings.
- Admission, JSON, KDL and submitted goals refuse the same checks. A fill cannot be made to set a reserved key later.
- A post [settles to its end](../explanation/decisions/goals-fire-in-thread-order.md) without counting rounds. A draft has a depth limit, and a key may be named `__proto__`.
- The host and worker examples are corrected, and every check runs on every pushed branch.

## What is left

1. **Watch a real release** in [the host](plan-a-real-host.md), including a restart and an independent restore. Decide [which approval a failure answers](review-after-0.8.md#which-approval-did-the-failure-answer) before letting the worker act. Keep publishing under human control during the trial.
2. **Decide four questions**, each with an example from a domain: whether a goal that has fired can still be reported lost, whether `keeps-set` reads what the thread expects or what the handles hold, whether an editor's direct `publish` is an override, and what consolidation does with two goals of one name. [The earlier review](review-0.8.md#what-only-the-owner-can-decide) records them.
3. **Cap the size of a request in the host.** Many references to one large value are each replaced by the whole value, so a small line can state a very large one. The engine limits depth, not size.
4. **Before somebody else opens a thread**, decide how a later correction of the reading will treat it. Today's cost nothing. The next one will.
