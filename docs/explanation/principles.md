# Design principles

Each principle says what it forbids and where it comes from. The
[vision](vision.md) decides what consequitur is and what it is for; these decide how it is built.

## The thread is the only truth

**Forbids** writing a handle directly, by anyone, the engine included: every change is a line,
and the thread determines the handles it expects under a given interpretation. A host that
[leaves a difference by policy](../how-to/be-the-authority.md#when-the-handles-fall-behind-the-lines)
owns the evidence for what it actually holds. Forbids a line that changes after it
is written: its id is the hash of its content and the previous id, computed once and stored. Forbids a third truth value in the reading: what no line in force says is not so, since every change is a line; a menu may still lack the draft and the instant of admission.

**From** the record that grew one field and one function per client meeting until nobody could
say why it held what it held — and, for the closed-world reading, from SQL's null, which made an absent value unknown and never recovered ([decision](decisions/closed-world-reading.md)).

## Conf, not code

**Forbids** special-casing a domain in the engine or embedding executable instructions in conf.
The schema names its gists, writers, bindings and laws as data. The application supplies the
implementation of each kind and any payload contracts. A later reader needs
[the conf and the code](../how-to/be-the-authority.md#what-to-keep-so-that-an-old-thread-can-be-read).

**From** the SAP example that started it: a new external fact had to become a line someone
posts, not a feature someone codes.

## A pure reading

**Forbids** a clock, a locale, randomness or I/O in the reading: `now` is an argument, strings
compare with `<`, never `localeCompare`. Forbids the reading from throwing on any thread that is
one chain declared for its schema: a payload that lacks what a rule reads states nothing. A thread
that is not one chain, or is declared for another schema, is not this thread under these rules, and
is refused whole. Forbids the reading from writing anything.

**From** the reading being shared by the server and every client: two readers of one thread must
agree, and a client must be able to read what it was given. The refusals, from [the chain is the
order](decisions/the-chain-is-the-order.md) and [the first line declares the
thread](decisions/the-first-line-declares-the-thread.md).

## The server decides, a client previews

**Forbids** a client sending a denunciation, a verdict or a reconciliation as a fact. A client
dry-runs and shows; the authority posts, judges and reconciles, and its answer is final.

**From** the dry run: a preview is advice against the thread as the client last saw it.

## Extension by registration

**Forbids** forking the engine to add a consequence. A rule contributes an expectation, a handle compares and answers, and a law judges the proposed change.
Each kind is registered by name in a kit. Forbids a kind that reaches outside the thread it is given.

**From** ProseMirror's split between a schema that is data and the specs and plugins that give it
behaviour: the vocabulary grows without the core learning a domain.

## Chosen dependencies

**Forbids** a dependency for what a few lines of our own would do, and one whose transitive graph
nobody has read. Each runtime dependency of a package is named in [how it works](how-it-works.md)
with what it does for us; the engine's reading stays pure whatever it depends on. Hashing uses
the platform's WebCrypto.

**From** a library meant to be audited before it decides who may do what — and from the
[decision](decisions/chosen-dependencies.md) that a condition language shared with kdlet is worth
more than a copy kept dependency-free.

## Cases are the test truth

**Forbids** separate copies of a live case in tests and in the playground. Both read the schema
and scenarios from `cases/<domain>/`. Assertions live in the tests. A compatibility fixture
preserves a particular past result so that a change to the live case cannot erase the evidence.

**From** fewrd, where the playground and the tests drifted apart when each kept its own examples.

## Strict types, no build in the loop

**Forbids** `any`, `@ts-ignore`, `@ts-expect-error`, and a build step in the loop contributors
run: `pnpm typecheck` checks the sources and `pnpm test` runs them through Vitest. The
publish build is additive.

**From** type-checking being the first safety net, and ceremony being the first thing people skip.

## A closed vocabulary

**Forbids** a second name for one thing, in code, documents or conversation, and a term the
[glossary](../reference/glossary.md) does not hold. A term is added by amending the glossary, when the
existing ones cannot say what is needed.

**From** the round that renamed «guards» to rules and «shell» out of the model: every extra name
is a second thing to explain.
