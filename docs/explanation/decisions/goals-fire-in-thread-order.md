# Goals fire in thread order

Status: settled 2026-10-06, built in the round «Order and scenarios» ([plan](../../project/plan.md) §4). What ends the rounds was corrected 2026-12-24.

## Context

Reconciliation runs in rounds and stops after three. The cap was there so that a thread could not go on settling for ever. It no longer protects anything: a goal writes its outcome once, an outcome can neither set a goal nor revoke, and a record gist carries no rules (the reader refuses one since the bug-fix round). So the rounds a post can need are bounded by the goals in force. What the cap still does is cut: a chain of three goals is refused by `settles` when a person's line triggers it, and left unsettled when a fact from outside does.

Every goal met in one reading fires in the same round. That is harmless while a condition is a conjunction of lines. It is wrong once `not` arrives with the conditions round: two goals can each fire because the other has not fired yet, and both do. Synchronous languages refuse this as an instantaneous loop, and the artifact-centric process models process one event to quiescence as a single step with rules firing in an order; both from memory, not re-read for this decision.

Whether a goal should be allowed to set a goal, so that a plan could unfold over time, was asked and set aside: templates do not need it ([templates are scenarios](templates-are-scenarios.md)), and with the population of goals fixed during a post the rounds end without a cycle check.

## Decision

A post runs to its end. Each round answers every handle denunciation and every warning, and the outcome of one goal: among the goals met and not yet fired, the one whose line comes first in reading order.

No number stops the rounds. Between two outcomes the lines the authority writes state nothing, so what the thread expects stands still, and each part of a handle is answered once at most. A part that differs again after its answer, or a new one that appears, is a fault of its handle kind: it is not answered again, the thread is left unsettled and `settles` refuses the line.

A goal still cannot set a goal, nor revoke.

## Consequences

`MAX_ROUNDS` goes. `rounds` in a dry run grows with the goals one line fires: measured on a thread of three thousand lines, a line that fires twenty goals costs about fifty milliseconds against twelve today, and a line that fires one costs the same as today. The reading keeps listing goals by name; the order of firing is the thread's. A reading that carries forward between rounds would remove the growth, and is not worth building until a schema shows the need.

The first form of this decision had a bound: the goals that had not fired, plus two. It cut threads that would have settled. A goal may wait for a record, which comes one round after the outcome that caused it, and a policy may hold a difference back until another value changes. Six goals in a row with a policy of seven entries need 33 rounds, and the bound gave eight. A larger number would multiply goals by policy entries and still not tell a long settling from a faulty kind. Watching what is answered does both. [The test](../../../packages/consequitur/test/settling.test.ts) plays that thread, a kind that never cures and one that names a new part each time.
