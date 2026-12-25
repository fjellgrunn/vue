# Verify @fjell/vue 0.1.0

## Reproduce from source

[Baseline 0.1.0 at 2772c0efc251](https://github.com/fjellgrunn/vue/tree/2772c0efc25190556ab2c3eb3977896e39c396ee) · [Evidence file](https://github.com/fjellgrunn/vue/blob/2772c0efc25190556ab2c3eb3977896e39c396ee/tests/views.test.mjs)

Run source checks only from a clean, trusted checkout. An installed package may omit the test suite. Read the test file, fixtures, hooks and service requirements before running any commands. Installation may download dependencies and execute project build steps.

Use a clean source checkout with Node.js 22.14+ or 24. Review the scripts and lockfile first.

```sh
npm ci
npm test
```

## Test the consumer separately

The following is a proposed application exercise. The linked source check covers one part of the problem. It cannot certify the consuming application.

1. Build a controlled loader for two owners with the same local entry number. Change the owner before the first load finishes and resolve the requests in reverse order.
2. **Observe success.** The page shows only the latest authorized view. Switching context clears prior values and page state.
3. **Break one assumption.** Resolve or reject the older promise last. Neither its data nor its error may overwrite the current result. Dispose the scope and repeat.
4. **Check the boundary.** The server supplies an authorized named view. A client-side filter cannot make an over-broad response safe.

Start with an assertion that fails for the intended reason. A missing tool, permission failure or skipped case cannot serve as that failure. Restore the correct implementation, repeat both checks and keep the failing fixture in the suite.

## Handoff

Return the sequence of loader calls, rendered view names and state transitions without embedding private fields.

Record the revision, runtime, command, exit status and skipped services. Separate the observed baseline, the observed application result and what remains unverified. Stop when the version or surface differs from the one reviewed. Request an updated source reference before proceeding.

[Integration](use.md) · [Machine contract](../FJELL_AGENT.json)
