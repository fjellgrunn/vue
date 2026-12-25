import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { effectScope, ref, createSSRApp, h } from "vue";
import { renderToString } from "@vue/server-renderer";
import { domain, project, identity, parent } from "@fjell/schema";
import { useFjellPage, useFjellView } from "@fjell/vue";

const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url)),
  );
const model = domain(read("cup"));
const data = read("cup-items");
const roster = data
  .filter((r) => r.key.kt === "registration")
  .map((r) => project(model, r, "roster"));
const key = roster[0].key;
const request = { key, context: "club-office", view: "roster" };
const page = {
  context: "club-office",
  view: "roster",
  kind: key.kt,
  parent: parent(key),
};
const tick = () => new Promise((resolve) => setImmediate(resolve));
function queue() {
  const pending = [];
  function load(q, signal) {
    return new Promise((resolve, reject) =>
      pending.push({ q, signal, resolve, reject }),
    );
  }
  return { pending, load };
}

test("the newest context wins even if a transport ignores cancellation", async () => {
  const { pending, load } = queue();
  const q = ref(structuredClone(request));
  const r = useFjellView(model, q, load);
  assert.equal(r.state.value.status, "loading");
  q.value.context = "other";
  assert.equal(pending.length, 2);
  assert.equal(pending[0].signal.aborted, true);
  assert.equal(pending[1].q.context, "other");
  pending[1].resolve(roster[0]);
  await tick();
  assert.equal(r.state.value.status, "ready");
  assert.deepEqual(r.state.value.data, roster[0]);
  assert.throws(() => {
    r.state.value.data.fields.shirt = 1;
  }, TypeError);
  assert.equal(Object.isFrozen(roster[0].fields), false);
  pending[0].reject(Error("old response"));
  await tick();
  assert.equal(r.state.value.status, "ready");
  q.value.key.loc[1].lk = "summit";
  assert.deepEqual(r.state.value, { status: "loading", data: null });
  pending[2].resolve(roster[4]);
  await tick();
  assert.deepEqual(r.state.value.data, roster[4]);
  q.value = null;
  assert.deepEqual(r.state.value, { status: "idle", data: null });
  r.stop();
});
test("a same-key refresh replaces state and does not retry a failed request", async () => {
  const { pending, load } = queue();
  const r = useFjellView(model, request, load);
  const a = r.refresh();
  assert.equal(pending[0].signal.aborted, true);
  pending[0].resolve(roster[0]);
  pending[1].reject(Error("sensitive details"));
  await a;
  assert.deepEqual(r.state.value, {
    status: "error",
    error: "load",
    data: null,
  });
  assert.equal(pending.length, 2);
  const retry = r.refresh();
  pending[2].resolve(null);
  await retry;
  assert.deepEqual(r.state.value, { status: "missing", data: null });
  r.stop();
  r.stop();
  await r.refresh();
  assert.equal(pending.length, 3);
});

test("invalid requests are blocked before I/O", async () => {
  for (const req of [
    { ...request, context: " " },
    { ...request, view: "prototype" },
    { ...request, key: { ...key, pk: "0" } },
    { ...request, key: { ...key, loc: [...key.loc].reverse() } },
  ]) {
    let calls = 0;
    const v = useFjellView(model, req, async () => {
      calls++;
    });
    assert.equal(calls, 0);
    assert.equal(v.state.value.error, "request");
    v.stop();
  }
  for (const bad of [
    { limit: 0 },
    { limit: 1001 },
    { limit: null },
    { offset: -1 },
    { offset: 1_000_001 },
    { parent: null },
    { parent: key },
    { kind: "notKnown" },
    { view: "missing" },
  ]) {
    let calls = 0;
    const v = useFjellPage(model, { ...page, ...bad }, async () => {
      calls++;
    });
    assert.equal(calls, 0);
    assert.equal(v.state.value.error, "request");
    v.stop();
  }
});

test("a response can expose only the exact projected shape for this coordinate", async () => {
  const ok = roster[0];
  for (const value of [
    undefined,
    {},
    roster[4],
    data[0],
    { ...ok, view: "other" },
    { ...ok, format: "other" },
    { ...ok, extra: 2 },
    { ...ok, fields: { ...ok.fields, extra: "private" } },
    { ...ok, fields: { shirt: 1 } },
    { ...ok, fields: { ...ok.fields, shirt: 0 } },
    { ...ok, fields: { ...ok.fields, shirt: 100 } },
    { ...ok, fields: { ...ok.fields, shirt: true } },
    { ...ok, fields: { ...ok.fields, position: null } },
    { ...ok, fields: { ...ok.fields, position: "\u0000" } },
    { ...ok, fields: { ...ok.fields, position: "\ud802" } },
  ]) {
    const v = useFjellView(model, request, async () => value);
    await tick();
    assert.deepEqual(v.state.value, {
      status: "error",
      data: null,
      error: "response",
    });
    v.stop();
  }
});

test("a page never mixes teams, repeated identities, more than the limit or malformed rows", async () => {
  for (const result of [
    [roster[0], roster[4]],
    [roster[0], roster[0]],
    {},
    null,
    roster.slice(0, 3),
    [data[0]],
    new Array(1),
  ]) {
    const v = useFjellPage(model, { ...page, limit: 2 }, async () => result);
    await tick();
    assert.deepEqual(v.state.value, {
      status: "error",
      error: "response",
      data: null,
    });
    v.stop();
  }
});

test("parents, page selection, reactivity and independent player lists", async () => {
  const selection = ref({ ...page, limit: 2, offset: 0 });
  const requests = [];
  const v = useFjellPage(
    model,
    () => selection.value,
    async (q) => {
      requests.push(q);
      return roster
        .filter((r) => identity(parent(r.key)) === identity(q.parent))
        .slice(q.offset, q.offset + q.limit);
    },
  );
  await tick();
  assert.deepEqual(v.state.value.data, roster.slice(0, 2));
  selection.value.offset = 2;
  await tick();
  assert.deepEqual(v.state.value.data, roster.slice(2, 4));
  selection.value.offset = 4;
  await tick();
  assert.deepEqual(v.state.value, { status: "ready", data: [] });
  assert.equal(requests.length, 3);
  const player = data.find((r) => r.key.kt === "player");
  const p = useFjellPage(
    model,
    { ...page, view: "directory", kind: "player", parent: null },
    async () => [project(model, player, "directory")],
  );
  await tick();
  assert.equal(p.state.value.data[0].fields.name, "Mina Solberg");
  v.stop();
  p.stop();
});
test("the field contract includes booleans, nullable values and integer normalization", async () => {
  const m = structuredClone(model);
  const k = m.items.player;
  k.fields = {
    points: { type: "integer" },
    active: { type: "boolean" },
    note: { type: "string", nullable: true },
  };
  k.views.directory = ["points", "active", "note"];
  const q = { ...request, view: "directory", key: { kt: "player", pk: "0" } };
  const p = {
    format: "fjell.view/1",
    view: q.view,
    key: q.key,
    fields: { points: -0, active: false, note: null },
  };
  const v = useFjellView(m, q, async () => p);
  await tick();
  assert.deepEqual(v.state.value.data.fields, {
    points: 0,
    active: false,
    note: null,
  });
  p.fields.active = "false";
  await v.refresh();
  assert.equal(v.state.value.error, "response");
  v.stop();
});

test("scope disposal aborts a slow request and prevents data reappearing", async () => {
  const scope = effectScope(),
    q = ref(request);
  const { load, pending } = queue();
  const v = scope.run(() => useFjellView(model, q, load));
  scope.stop();
  assert.equal(pending[0].signal.aborted, true);
  pending[0].resolve(roster[0]);
  await tick();
  assert.deepEqual(v.state.value, { status: "idle", data: null });
  q.value = { ...request, context: "new" };
  await tick();
  assert.equal(pending.length, 1);
});

test("server render waits for the selected view and escapes field data", async () => {
  const view = structuredClone(roster[0]);
  view.fields.position = "<b>Forward</b>";
  const app = createSSRApp({
    setup() {
      const r = useFjellView(model, request, async () => {
        await tick();
        return view;
      });
      return () => h("span", r.state.value.data?.fields.position ?? "pending");
    },
  });
  assert.equal(
    await renderToString(app),
    "<span>&lt;b&gt;Forward&lt;/b&gt;</span>",
  );
});

test("a throwing selector clears the old row, aborts pending work and recovers without a retry loop", async () => {
  const gate = ref(true);
  const { load, pending } = queue();
  let calls = 0;
  const r = useFjellView(
    model,
    () => {
      calls++;
      if (!gate.value) throw Error("not available");
      return request;
    },
    load,
  );
  assert.equal(calls, 1);
  pending[0].resolve(roster[0]);
  await tick();
  assert.equal(r.state.value.status, "ready");
  gate.value = false;
  assert.deepEqual(r.state.value, {
    status: "error",
    data: null,
    error: "request",
  });
  gate.value = true;
  assert.equal(pending.length, 2);
  gate.value = false;
  assert.equal(pending[1].signal.aborted, true);
  pending[1].resolve(roster[0]);
  await tick();
  assert.equal(r.state.value.error, "request");
  gate.value = true;
  pending[2].resolve(roster[0]);
  await tick();
  assert.equal(r.state.value.status, "ready");
  r.stop();
});
