# Vue playbooks · TypeScript

## Choose the boundary

Can a late response put the wrong player on a team sheet? Harbor and Summit both have a registration zero. These Vue 3 readers check the whole path and the projected fields, clear old data when the selection changes and ignore replies from an earlier selection.

Use a local ref for static data. Use your application’s authorization layer to decide who may see which fields. If a full private Item reaches the browser, a display filter is already too late.

## Connect a roster

1. Start with `fixtures/cup.json`. A player has an independent ID. A registration belongs to a season inside one team. Keep the relation between the two explicit.
2. Project the registration as `roster` and the player as `directory` in trusted code. Inspect `examples/make-data.mjs` for the synthetic equivalent. The live browser receives only public views and the link key for this exercise.
3. Build the reactive parent in `examples/Sheet.vue`. Give each component its own reader. Key list items by the complete identity. Forward cancellation to the client where available.
4. Start one slow read and change teams immediately. Observe the list clear, the second team render, and the late response have no effect. Assert that the old key never becomes active again.

## Probe the limits

- Switch between the two numeric zeros. Reverse the parents or send the string `"0"`. The latter inputs must fail before loading.
- Return an extra field, duplicate row or a row from the other team. Reject the entire result. No partial page should remain visible.
- Rotate the context while a read is pending. Let the original request complete, then simulate a failed replacement. Confirm no stale state or server message is displayed.
- Dispose the effect scope during a load. Ensure the abort signal fires. Render a position containing HTML on the server and check escaping.

## Evidence for review

```sh
npm ci && npm test && npm run example && npm pack --dry-run
node --test --experimental-test-coverage tests/*.test.mjs
```

The server example prints `<span>7</span>`. In the Vite demo, switch to Summit FC, then press **Race two reads**. The older reply arrives last. Eli Nord still holds Summit’s registration zero. [Open the component](examples/Sheet.vue) to see how it works.

The local race deliberately ignores one abort signal. A real client should use it. The demo has no identity provider, persistence or production endpoint.

Return the commit, observed pass/fail counts, one positive and one negative case, plus any unverified behavior. Never paste the connection string, document, physical address or customer identifiers.
