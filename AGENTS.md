# Working on vue

Can a late response put the wrong player on a team sheet? Harbor and Summit both have a registration zero. These Vue 3 readers check the whole path and the projected fields, clear old data when the selection changes and ignore replies from an earlier selection.

## Decide before coding

`useFjellView` checks a single `fjell.view/1` projection or an explicit missing result. `useFjellPage` checks a page of unique projections for one kind, one view and one direct parent. Both accept a request, ref or getter. A change to the full key, context, view, parent or page discards the previous data synchronously. A late response cannot repopulate it, even when a loader ignores cancellation.

Use a local ref for static data. Use your application’s authorization layer to decide who may see which fields. If a full private Item reaches the browser, a display filter is already too late.

1. Identify the authorized scope, kind, ID type, complete nearest-parent-first path and required operations. A role or label from a URL is insufficient to authorize a read.
2. Read [the runnable example](examples/demo.mjs) and [playbooks](docs/playbooks.md). Reproduce the smallest relevant case with synthetic data.
3. Add the missing test first. Keep versioned fixtures and existing consumers working. A change to stored bytes needs a new format, a compatibility reader and a reviewed migration.
4. Test the public interface and an error path. Do not turn a missing feature into a quiet fallback. Leave real user records, production environments and release tags alone.
5. Report the revision, runtime, commands, failures, evidence and limits. Keep credentials, full records and physical keys out of logs.

## Verify here

Use Node.js 22.14+ or 24. The demo uses synthetic local data and the pinned source revision of Fjell Schema. No credentials are needed.

```sh
npm ci && npm test && npm run example && npm pack --dry-run
node --test --experimental-test-coverage tests/*.test.mjs
```

The server example prints `<span>7</span>`. In the Vite demo, switch to Summit FC, then press **Race two reads**. The older reply arrives last. Eli Nord still holds Summit’s registration zero. [Open the component](examples/Sheet.vue) to see how it works.

The local race deliberately ignores one abort signal. A real client should use it. The demo has no identity provider, persistence or production endpoint.
