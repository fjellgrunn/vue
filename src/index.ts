/**
 * Reactive readers for explicit Fjell projections. The server decides which
 * fields can be sent. Reject any unexpected response before it reaches a view.
 */
import {
  computed,
  getCurrentInstance,
  getCurrentScope,
  onScopeDispose,
  onServerPrefetch,
  shallowRef,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
} from "vue";
import {
  domain,
  identity,
  key,
  parent,
  type Domain,
  type Key,
  type Projection,
  type Field,
  type Scalar,
} from "@fjell/schema";

export type { Key, Projection } from "@fjell/schema";
export interface ViewRequest {
  readonly context: string;
  readonly key: Key;
  readonly view: string;
}
export interface PageRequest {
  readonly context: string;
  readonly kind: string;
  readonly parent: Key | null;
  readonly view: string;
  readonly limit?: number;
  readonly offset?: number;
}
export type Page = Required<PageRequest>;
export type Loader<Q> = (request: Q, signal: AbortSignal) => Promise<unknown>;
export type State<T> =
  | { readonly status: "idle" | "loading" | "missing"; readonly data: null }
  | { readonly status: "ready"; readonly data: T }
  | {
      readonly status: "error";
      readonly data: null;
      readonly error: "request" | "load" | "response";
    };

export interface Resource<T> {
  readonly state: ComputedRef<State<T>>;
  /** Drop the old value and read the current selection again. */
  refresh(): Promise<void>;
  /** Stop watching and cancel any outstanding read. Scope disposal also stops it. */
  stop(): void;
}

function check(value: unknown): asserts value {
  if (!value) throw new Error("Invalid Fjell view");
}
function exact(
  value: unknown,
  names: readonly string[],
): asserts value is Record<string, unknown> {
  check(
    value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      (Object.getPrototypeOf(value) === Object.prototype ||
        Object.getPrototypeOf(value) === null) &&
      Object.keys(value).length === names.length &&
      names.every((name) => Object.hasOwn(value, name)),
  );
}

function scalar(field: Field, value: unknown): Scalar {
  if (value === null) {
    check(field.nullable === true);
    return null;
  }
  switch (field.type) {
    case "integer":
      check(
        typeof value === "number" &&
          Number.isSafeInteger(value) &&
          value >= (field.min ?? Number.MIN_SAFE_INTEGER) &&
          value <= (field.max ?? Number.MAX_SAFE_INTEGER),
      );
      return Object.is(value, -0) ? 0 : value;
    case "boolean":
      check(typeof value === "boolean");
      return value;
    case "string":
      check(typeof value === "string" && !/[\u0000\ud800-\udfff]/u.test(value));
      return value;
  }
}

function definition(model: Domain, kind: string, view: string) {
  check(typeof kind === "string" && Object.hasOwn(model.items, kind));
  const spec = model.items[kind]!;
  check(typeof view === "string" && Object.hasOwn(spec.views, view));
  return spec;
}

function projection(
  model: Domain,
  kind: string,
  view: string,
  raw: unknown,
): Projection {
  exact(raw, ["format", "key", "view", "fields"]);
  check(raw.format === "fjell.view/1" && raw.view === view);
  const checked = key(model, raw.key);
  check(checked.kt === kind);
  const spec = definition(model, kind, view);
  const names = spec.views[view]!;
  const values = raw.fields;
  exact(values, names);
  const fields = Object.fromEntries(
    names.map((name) => [name, scalar(spec.fields[name]!, values[name])]),
  );
  return { format: "fjell.view/1", key: checked, view, fields };
}

// Objects returned here are freshly constructed from validated input.
// Neither a reactive request nor an object supplied by the loader is frozen.
function freeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const v of Object.values(value)) freeze(v);
    Object.freeze(value);
  }
  return value;
}
function context(value: string): string {
  check(
    typeof value === "string" && value.trim().length > 0 && value.length <= 256,
  );
  return value;
}
function reader<Input extends object, Q, T>(
  source: MaybeRefOrGetter<Input | null>,
  parse: (input: Input) => Q,
  load: Loader<Q>,
  validate: (request: Q, result: unknown) => T | null,
): Resource<T> {
  const current = shallowRef<State<T>>(
    Object.freeze({ status: "idle", data: null }),
  );
  const state = computed(() => current.value);
  let active: AbortController | undefined;
  let stopped = false;
  let pending = Promise.resolve();
  function publish(value: State<T>) {
    current.value = Object.freeze(value);
  }
  // Validate while Vue tracks the inputs. One selector call per change, even
  // when the getter or a nested field throws during a context transition.
  type Selection = { ok: true; value: Q | null } | { ok: false };
  function select(): Selection {
    try {
      const value = toValue(source);
      return { ok: true, value: value === null ? null : freeze(parse(value)) };
    } catch {
      return { ok: false };
    }
  }
  async function run(selection: Selection) {
    if (stopped) return;
    const controller = new AbortController();
    const previous = active;
    active = controller;
    previous?.abort();
    if (controller.signal.aborted) return;
    let stage: "request" | "load" | "response" = "request";
    try {
      check(selection.ok);
      const q = selection.value;
      if (q === null) {
        publish({ status: "idle", data: null });
        return;
      }
      publish({ status: "loading", data: null });
      if (controller.signal.aborted) return;
      stage = "load";
      const raw = await load(q, controller.signal);
      if (controller.signal.aborted) return;
      stage = "response";
      const data = validate(q, raw);
      if (controller.signal.aborted) return;
      if (data === null) publish({ status: "missing", data: null });
      else publish({ status: "ready", data: freeze(data) });
    } catch {
      if (!controller.signal.aborted)
        publish({ status: "error", data: null, error: stage });
    } finally {
      if (active === controller) active = undefined;
    }
  }
  function start(selection: Selection) {
    pending = run(selection);
    return pending;
  }
  function refresh() {
    return stopped ? Promise.resolve() : start(select());
  }
  const unwatch = watch(select, start, { immediate: true, flush: "sync" });
  function stop() {
    if (stopped) return;
    stopped = true;
    unwatch();
    active?.abort();
    publish({ status: "idle", data: null });
  }
  if (getCurrentScope()) onScopeDispose(stop);
  if (getCurrentInstance()) onServerPrefetch(() => pending);
  return { state, refresh, stop };
}

/** Supply null to deselect. A null result means this authorized record is absent. */
export function useFjellView(
  profile: unknown,
  request: MaybeRefOrGetter<ViewRequest | null>,
  load: Loader<ViewRequest>,
): Resource<Projection> {
  const model = domain(profile);
  return reader(
    request,
    (r) => {
      const k = key(model, r.key);
      definition(model, k.kt, r.view);
      return { context: context(r.context), key: k, view: r.view };
    },
    load,
    (q, raw) => {
      if (raw === null) return null;
      const item = projection(model, q.key.kt, q.view, raw);
      check(identity(item.key) === identity(q.key));
      return item;
    },
  );
}

/** A single strict page. Do not merge responses across parents or contexts. */
export function useFjellPage(
  profile: unknown,
  request: MaybeRefOrGetter<PageRequest | null>,
  load: Loader<Page>,
): Resource<readonly Projection[]> {
  const model = domain(profile);
  return reader(
    request,
    (r) => {
      const spec = definition(model, r.kind, r.view);
      const owner = r.parent === null ? null : key(model, r.parent);
      check(spec.parents[0] === owner?.kt);
      const limit = r.limit === undefined ? 50 : r.limit,
        offset = r.offset === undefined ? 0 : r.offset;
      check(
        Number.isSafeInteger(limit) &&
          limit >= 1 &&
          limit <= 1000 &&
          Number.isSafeInteger(offset) &&
          offset >= 0 &&
          offset <= 1_000_000,
      );
      return {
        context: context(r.context),
        parent: owner,
        kind: r.kind,
        view: r.view,
        limit,
        offset,
      };
    },
    load,
    (q, raw) => {
      check(Array.isArray(raw) && raw.length <= q.limit);
      const seen = new Set<string>();
      return Array.from(raw, (row) => {
        const checked = projection(model, q.kind, q.view, row);
        const p = parent(checked.key);
        check(
          p === null
            ? q.parent === null
            : q.parent !== null && identity(p) === identity(q.parent),
        );
        const token = identity(checked.key);
        check(!seen.has(token));
        seen.add(token);
        return checked;
      });
    },
  );
}
