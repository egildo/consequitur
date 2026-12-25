# consequitur-render

**Package:** `consequitur-render`. The names of the thread, the reading and the schema are from `consequitur`.

This page covers every export of `consequitur-render`: helpers that turn a [reading](glossary.md) into DOM, owning no markup and no style. `lineFacts` is pure. `previewer` uses timers and touches no DOM. `keyed` and `band` touch the DOM, which they take as an argument or from `document`. The application builds every node and paints every class.

It has no dependency of its own, and `consequitur` is a peer dependency.

## `lineFacts`

```ts
interface LineFacts {
  line: EventLine;
  inForce: boolean;
  /** The line in force that revokes this one. */
  revokedBy?: EventLine;
  /** This line is a goal: its reading. */
  goal?: GoalReading;
  /** This line was written by a goal: that goal's line id. */
  writtenBy?: LineId;
  /** A goal line: its warning lines, by the path of the node each names. */
  warnings?: Record<string, EventLine>;
  /** A goal line: whether its outcome is locked against revoking. */
  locked?: boolean;
}

function lineFacts(lines: EventLine[], reading: Reading, schema: Schema): LineFacts[];
```

The facts the reading holds about each line of a thread, one entry for each line, in reading order whatever the order given. `reading` is the reading of `lines` under `schema`.

- `inForce` says whether the line is in force.
- `revokedBy` is the line in force that revokes it, by a `revoke` binding of the schema: an earlier line, of a gist the binding lists. When several do, the last in reading order.
- `goal`, `warnings` and `locked` are set on a [goal](glossary.md)'s line only: its reading, its [warning](glossary.md) lines by path (empty when it has none), and its `final`.
- `writtenBy` is set on a line whose writer is `goal::<id>`.

It throws what [`inOrder`](thread.md#inorder) throws. A domain's own facts are the application's.

```ts
for (const facts of lineFacts(state.lines, reading, schema)) {
  // facts.line, facts.inForce, facts.revokedBy, facts.goal …
}
```

## `keyed`

```ts
interface Keyed<T> {
  /** Brings the root up to the items, in their order. */
  update(items: T[]): void;
  node(id: string): HTMLElement | undefined;
  clear(): void;
}

function keyed<T>(
  root: HTMLElement,
  spec: {
    id(item: T): string;
    /** Everything the node shows that can change; a change rebuilds the node. */
    key(item: T): string;
    build(item: T): HTMLElement;
  },
): Keyed<T>;
```

Nodes kept by id under `root`. `update` builds a node once for each id and builds it again only when its key changes. A new item's node is inserted at its place, a node whose item is gone is removed, and a node whose id and key are unchanged is not built again. It keeps focus and scroll while it stays in its place; when the order changes it may be moved, and a moved node loses the focus. `node` gives the node of an id; `clear` forgets every node and empties the root.

**The `key` must include everything the node shows.** `keyed` compares nothing but the key: a node whose key is unchanged is never built again, so a part of the item that the node shows and the key leaves out stays as it was drawn. Put every part of the item the node draws into `key`, as a string, for example with `JSON.stringify` of a list of those parts.

What changes often and costs nothing to redraw, such as selected or lit, is a class the application sets on `node(id)`, outside the key. A node built again starts without it, so those classes are set after every `update`.

## `previewer`

```ts
interface Previewer<D, A> {
  /** The draft changed (or closed, with null). */
  change(draft: D | null): void;
  /** The answer on screen, and whether it answers the draft as it is. */
  current(): { key: string; answer: A; fresh: boolean } | null;
  dispose(): void;
}

function previewer<D, A>(spec: {
  /** Default 250 ms. */
  delay?: number;
  keyOf(draft: D): string;
  run(draft: D): Promise<A>;
  /** Called with the answer to show, or null; `fresh` false while a newer draft waits. */
  show(answer: A | null, fresh: boolean): void;
  /** Called when the run of the draft on screen rejects. */
  onError?(error: unknown, draft: D): void;
}): Previewer<D, A>;
```

The [dry run](glossary.md) while a draft is composed. After `delay` milliseconds with no change, it runs the draft, and shows the answer with the key of the draft it answers.

- While a newer draft waits, the last answer is shown with `fresh: false`.
- An answer that arrives for a draft that has moved on, closed or been disposed is dropped.
- A draft whose key is the one in hand changes nothing. One whose key is the answer's on screen shows it fresh again, with no new run.
- `change(null)` forgets the answer and shows `null`.
- A run that rejects leaves the answer on screen, stale, and calls `onError` with the error and the draft, when the draft is still the one on screen; without `onError` the rejection is dropped. The same draft coming back is run again.

`fresh` compares keys only. The previewer cannot observe a changed thread, a new policy or a deadline passing. Include the revision of the inputs in the key and call `change` when they change. The authority [checks the review on submission](posting.md#the-reviewed-post). The previewer uses timers and needs no DOM.

```ts
const preview = previewer({
  keyOf: (draft) => JSON.stringify([revision, draft]),
  run: (draft) => dryRun(state, draft, schema, new Date().toISOString(), { policy }),
  show: (answer, fresh) => drawPreview(answer, fresh),
});
input.addEventListener('input', () => preview.change(readDraft()));
```

## `band`

```ts
interface Band {
  /** Whether a drag holds the band, from its start to its end. */
  readonly dragging: boolean;
  /** Starts a drag from `from`; resolves with the line id dropped on, or null. */
  drag(
    from: HTMLElement,
    event: PointerEvent,
    spec: {
      candidates: string[];
      /** The line an element stands for; default: the `data-line-id` of its closest ancestor. */
      lineOf?(element: Element): string | null;
      /** The candidate under the pointer, or null. */
      onTarget(id: string | null): void;
    },
  ): Promise<string | null>;
  /** Draws the line from one element to another (hover), or clears it. A drag owns the band: a hover leaves it alone. */
  point(from: HTMLElement | null, to: HTMLElement | null): void;
  /** Draws again where the ends are: the layer scrolled or an element moved. */
  redraw(): void;
  /** Ends a drag in hand with null, then removes the drawing and the window listener. */
  dispose(): void;
}

function band(layer: HTMLElement): Band;
```

The [band](glossary.md): a curve drawn over a layer from one end to another. `layer` is an element over the scroll area, and must be positioned: the band appends one `<svg>` to it that covers it, with a path and two dots.

- **Classes.** The svg has the class `band`, the path `band-path`, the dots `band-dot` and `band-start` or `band-end`. `data-mode` on the svg is `drag` or `hover`, and the svg is `hidden` when idle. The band sets no colour, and is never the target of a pointer (`pointer-events: none`).
- **`drag`** draws the band from `from` to the pointer, and resolves with the candidate dropped on, the id `lineOf` gives for the element under the pointer at `pointerup`, or `null`. `onTarget` is told each time the candidate under the pointer changes, and `null` once the drag ends over one. Esc, a `pointercancel`, and `from` leaving the page end it with `null`. A second drag while one holds the band, or a button other than the first, resolves `null` at once. Its listeners are on `window`, in the capture phase, so a synthetic `PointerEvent` drives it.
- **`dragging`** is true from the call of `drag` to the end of the drag.
- **`point`** draws the band from one element to another, for a hover, or clears it given `null`. It does nothing while a drag holds the band.
- An end that is a node with `data-line-id` is met at the edge that faces the other end; any other end at its centre. An element end that leaves the page ends the band.

```ts
const pointer = band(layer);
slot.addEventListener('pointerdown', async (event) => {
  const id = await pointer.drag(slot, event, { candidates, onTarget: (id) => highlight(id) });
  if (id !== null) attach(id);
});
```
