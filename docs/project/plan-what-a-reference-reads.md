# Plan: what a reference reads

Status: built on 24 December 2026 and reviewed, not released. It carries out [the road to 0.9](next.md), from [the review after 0.8](review-after-0.8.md).

A line may say `{ "$value": "lead" }` in place of a name. In 0.8 that reference means one thing to admission, another to the rules, a third to a condition and a fourth to a law. **After this plan a schema author can say which value each use reads, and what happens when it is missing.** The line format, the ids and the six packages stay.

## 1. The promise stays

A stored thread keeps its reading in every release. So the work divides in two:

- **What may be written from now on** gets stricter for every schema. A refused draft is loud, and nothing already stored changes its meaning.
- **How a stored line is read** changes only for a schema that asks for it, with `"edition": 2` in its head. A schema without the key is read exactly as 0.8 reads it.

A schema of the first edition may hold a check that no line can meet, and 0.8 reads its threads. Refusing that schema would leave those threads with nothing to read them, so its checks are questioned in the second edition only.

### The key

| Candidate | For | Against |
|---|---|---|
| **`edition`** | The established name: Rust lets each crate choose one, for the same reason. No page of this project used the word for anything else | It says nothing of references |
| `reading` | The project's own word for what follows from a thread | It already names the value the engine returns and the act of reading. «The second reading» would be ambiguous on every page |
| `references` | Says what changed first | Looks like a list. The next change may concern something else |

The pick is `edition`. It has one legal value, `2`, and is left out for the first edition, so a conf has one way to be written. Leaving it out leaves `schemaJson` and every fingerprint as they were. A reader from 0.8 refuses the key by name, in JSON and in KDL, so an old host cannot read a new schema the old way without a word.

The key goes with `name` and `version`, which a thread declares. An author who adds it gives the schema a new version: the first line is the only thing on a thread that tells the two apart.

Two schemas of different editions are in conflict when their threads are consolidated, and a person answers.

## 2. What a reference reads

The table for schema authors is in [the reference](../reference/conditions.md#what-a-reference-reads). These are the choices behind it.

- **A payload reads what is stated outright**, once, in both editions. It can therefore read an earlier value than the one the thread expects. Reading until nothing changes would need a proof that it ends, and would change what old lines say.
- **A line that holds a reference feeds no other reference.** The core cannot know which keys an outside rule looks at, so it does not guess. A goal's `when` and `with` are the exception: they are read by the goal, not by a rule.
- **Completeness is asked of what is written in a check or a draft.** A stored line is met as the thread reads it, already without what is missing.
- **A `line` check that lacks a value is false, and a `not` around it is true.** `not` keeps its one meaning.
- **`matches-target` compares two payloads**, so it reads them as payloads are read. It looks at the thread just before the post, when the target still stands.
- **A policy is left alone.** It names plain values.

## 3. What may be written

For every schema, whichever edition it chooses:

- **A fill** may not hold a reference, at any depth, in a field its `where` names, unless another field written outright already keeps the fill from applying.
- **A submitted goal** may not check for `$writer`, `$draft`, `$now` or `$set`, at any depth, nor name a gist the schema lacks. Its outcome may not be the opening or a record.
- **The opening** must be a line somebody can write: not a record nor a revoke, and open to a kin other than `goal`. No post could ever open a thread otherwise. Only a host that wrote the first line without `post` could have.

A stored goal that holds one of these is read as before, and still fires. The fill in its `with` is written when it does. Closing the door does not disarm what is inside, so a host can [list those lines](../how-to/change-a-kit.md#find-the-lines-admission-would-refuse-today).

## 4. Order of work

1. Record what 0.8.0 does, from its tag, on every history this plan touches: previews, refusals, batches, handles and readings at each head.
2. Tighten admission and authoring. Compare with the record.
3. Build the second edition behind its key. The record must not move.
4. Rehearse the upgrade: every case, a review pending across the upgrade and an answered request asked again.
5. Fill the gaps in the tests of 0.8 and run them on proposed changes.
6. Investigate, without changing: the bound on settling, deep nesting and special keys.
7. Documents, then a review by agents who did not write the code.

## 5. Done when

- [x] A test holds the 0.8.0 record: the same reading at every head, and the same answers but for the refusals listed by name.
- [x] The two fills of the warehouse: the first is refused, and on a stored thread the reader still shows what they did.
- [x] A host can list the stored lines that admission would refuse today.
- [x] Each use of a reference has a test under both editions, with a rule from outside the base kit among them.
- [x] JSON, KDL and a submitted goal refuse the same checks in the second edition.
- [x] `edition` survives JSON and KDL, moves the fingerprint, and is refused by 0.8.0.
- [x] A review made by 0.8.0 is posted after the upgrade, or refused, never applied to something else.
- [x] Old baselines and fingerprints pass with their data unchanged.
- [x] All checks pass, with packed installs on Node 20 and 24.

## 6. Left out

- **What belongs to [the real host](plan-a-real-host.md)**: watching a release, and which approval a failure answers. Both need the owner, and `imprimatur` has a repository of its own.
- **A release.** The version, the tag and the publication wait for the owner's word.
- **The open choices** [listed at the end of the road](next.md): fired goals reported lost, held or expected members in `keeps-set`, editorial overrides, shared goal names.
- **A reference to a list inside a `join` list.** It states nobody, as in 0.8. The rule would have to say what a list inside a list means.
