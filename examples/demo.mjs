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
