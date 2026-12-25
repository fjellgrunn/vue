[![Fjell · TypeScript · Vue](docs/cover.jpg)](https://getfjell.com/)

# Fjell Vue for TypeScript

**Can a late response put the wrong player on a team sheet?** Harbor and Summit both have a registration zero. These Vue 3 readers check the whole path and the projected fields, clear old data when the selection changes and ignore replies from an earlier selection.

[Runnable example](examples/demo.mjs) · [Agent instructions](AGENTS.md) · [Playbooks](docs/playbooks.md) · [Fjell field guide](https://getfjell.com/)

## Run the example

This is a v0.1.0 source project. Start in a clean checkout with Node.js 22.14+ or 24.
The demo uses synthetic local data and the pinned source revision of Fjell Schema. No credentials are needed.

```sh
npm ci && npm run build && npm run example && npm run dev
```

The server example prints `<span>7</span>`. In the Vite demo, switch to Summit FC, then press **Race two reads**. The older reply arrives last. Eli Nord still holds Summit’s registration zero. [Open the component](examples/Sheet.vue) to see how it works.

```js
import { readFileSync } from "node:fs";
import { domain, project } from "@fjell/schema";
import { useFjellView } from "@fjell/vue";
import { createSSRApp, h } from "vue";
import { renderToString } from "@vue/server-renderer";

const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url)),
  );
const model = domain(read("cup"));
const row = read("cup-items").find((r) => r.key.kt === "registration");
const view = project(model, row, "roster");
const app = createSSRApp({
  setup() {
    const request = { context: "practice", key: row.key, view: "roster" };
    const { state } = useFjellView(model, request, async () => view);
    return () =>
      h("span", state.value.data?.fields.shirt?.toString() ?? "Loading");
  },
});
console.log(await renderToString(app));
```

## When to use it

`useFjellView` checks a single `fjell.view/1` projection or an explicit missing result. `useFjellPage` checks a page of unique projections for one kind, one view and one direct parent. Both accept a request, ref or getter. A change to the full key, context, view, parent or page discards the previous data synchronously. A late response cannot repopulate it, even when a loader ignores cancellation.

Use a local ref for static data. Use your application’s authorization layer to decide who may see which fields. If a full private Item reaches the browser, a display filter is already too late.

## Connect a transport

- Pass a trusted domain, a reactive request and an asynchronous loader. The loader receives a checked, frozen request and an `AbortSignal`. Return parsed data or throw on a transport error. Only an authorized absence should return `null` for a single read. An empty page is `[]`. The page limit defaults to 50, at most 1,000. Offsets range from 0 to 1,000,000.
- Rotate the non-secret `context` label on login changes or permission revisions. Pass a null request during sign-out. A trusted server must enforce scope and return exactly the declared fields. The context label never serves as proof of access.
- Render from `state.value`. Only `ready` includes data. Other states are `idle`, `loading`, `missing` or `error`. Errors identify the stage (`request`, `load` or `response`) without echoing raw exceptions. Invoke `refresh()` after a write or an explicit retry. There is no automatic retry, global cache or background poll.
- Vue disposes a reader with its scope. Call `stop()` for readers used outside a scope. Server rendering awaits the initial selection. Create each reader per request and make the same initial selection on hydration.
- A checked page cannot prove that the server sorted it correctly, returned every matching row or served a fresh snapshot. Keep a stable sort or snapshot on the server.

## Verify a change

```sh
npm ci && npm test && npm run example && npm pack --dry-run
node --test --experimental-test-coverage tests/*.test.mjs
```

Use the pinned revisions in this repository. See the [playbooks](docs/playbooks.md)
for failure cases and the [Apache 2.0 license](LICENSE) for terms.
