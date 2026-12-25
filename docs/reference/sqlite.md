# The SQLite store

Package `consequitur-sqlite`. It keeps any number of threads in one SQLite file, with what [the authority](../how-to/be-the-authority.md) must keep beside them: the reviews, the answers to requests and a second copy. It needs Node 22.13 or later, for `node:sqlite`.

```ts
openStore(file: string, thread: string, options: StoreOptions): Promise<Store>
threadsIn(file: string): string[]
copyName(thread: string): string
```

`openStore` opens the thread of that name, new or stored, and creates the file if there is none. It rejects when the stored thread was opened under another schema, and says which parts of the schema differ. `threadsIn` names the threads that have a line, and throws when there is no such file. `copyName` is the name of a thread's file in the folder of second copies.

```ts
/** What a writer is told. `head` is the last line the request's batch wrote, the same each time that request is sent. */
export type Reply = { head: string } | Refused | { unknown: true };

/** A refusal: its code for the program, and a sentence for a person. */
export type Refused = { refused: string; detail: string };

/** One thread, kept in the database. Every call reads what is stored: nothing is remembered between calls. */
export interface Store {
  /** The lines and the handles, read as of one moment. */
  read(): ThreadState;
  /** Shows what a draft would do and keeps the review, so that another process can submit it. */
  preview(draft: LineDraft, now: string): Promise<{ ref: string; run: DryRun } | Refused>;
  /** The draft that a review of this thread is about, and the last line there was when it was made. */
  reviewed(ref: string): { draft: LineDraft; head: string | null } | undefined;
  /** Writes the reviewed draft: lines, handles and the answer to the request in one transaction, only if the last line has not moved. */
  submit(request: string, ref: string, writer: Writer, now: string): Promise<Reply>;
  /** Whether the lines are whole, agree with the handles and begin with exactly those of the second copy. */
  verify(): Promise<{ ok: true } | { ok: false; why: string }>;
  /** How the second copy stands to a thread that verifies: `behind` lacks its last lines, `none` was never made. */
  copied(): 'matches' | 'behind' | 'none';
  /** Writes the lines and the seal to the second copy. Rejects, and writes nothing, when the thread does not verify. */
  copy(): Promise<void>;
  close(): void;
}

export interface StoreOptions {
  /** The schema of the thread, with its contracts if it has any. A stored thread keeps the schema it was opened with. */
  schema: Schema;
  /** What the host leaves unanswered. Give the same one each time: the handles are checked against it. */
  policy?: Policy;
  /** The name of the code that judges, such as `consequitur@0.9.0`. It is kept with each line. */
  code: string;
  /** The folder of the second copy, which must exist. */
  copies: string;
  /** For tests: called in `submit` before each statement that writes, before the commit and after it. */
  step?: () => void;
}
```

## What a post goes through

1. `preview` runs the draft on the stored thread and keeps the review under a random `ref`. It refuses what admission or a law would refuse.
2. `submit` takes that `ref` with the authenticated writer and a name for the request. It judges the draft again, outside the transaction.
3. The lines, the handles and the answer go into the file in one transaction, only if the thread's last line is still the one that was read.

| `submit` answers | When |
|---|---|
| `{ head }` | The batch is written, now or by the same request before |
| `{ refused: 'conflict' }` | Another line was written between the reading and the writing. Preview again |
| `{ refused: 'request-reused' }` | This writer used the request's name for another review |
| `{ refused }` with [another code](posting.md) | The engine refuses the draft. `stale-review` says that the thread, or what the draft would do, is no longer what was reviewed |
| `{ unknown: true }` | No such review on this thread, or it belongs to another writer |

A lost response is asked for again with the same `request` and `ref`. If `submit` rejects, the outcome is not known: send the same request again.

## The second copy

`copy` writes the thread to `copies/<name>.json`: its lines, its schema, the code that judged each run of lines and a [seal](thread.md) of the first and last line. It verifies the thread first, so a thread that was rolled back cannot overwrite the evidence of it. `verify` checks the lines and the handles, and that the thread begins with exactly the lines of the copy.

**Call `verify` before a post and `copy` after it.** The store does neither by itself. A copy on the same disk finds out a database that was replaced, and is lost with the disk. Whoever can change both can hide it. The store itself writes the folder, so after each `copy` send the file somewhere the store's writers cannot change, for example by pushing it to a repository.

The copy does not hold the handles, the policy, the reviews or the answers to requests, and no call puts a thread back from it. The lines can be read and verified without the database, and [the handles rebuilt](../how-to/be-the-authority.md#when-the-handles-fall-behind-the-lines) from them. A request accepted before the loss then gets `{ unknown: true }`: look for its line on the thread before you decide again.

## What it does not do

- **It does not know who is writing.** The writer passed to `submit` must come from your own sign-in.
- **It does not keep the kit.** `code` names what judged a line, and [an old thread is read](../how-to/be-the-authority.md#what-to-keep-so-that-an-old-thread-can-be-read) with that code.
- **It reads the whole thread for each call.** That suits a thread of a case, and not one that grows without end.
- **It deletes nothing**, reviews included.

The [twelve host checks](../../packages/consequitur/examples/checks.ts) run against it with two processes on one file, each killed after every write. Three stores broken on purpose fail them. The schema of the test has no draft that time overtakes, so that one check is not made.
