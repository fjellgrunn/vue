/** Build only the public season projections used by the browser. */
import { readFileSync, writeFileSync } from "node:fs";
import { domain, snapshot, project, identity } from "@fjell/schema";
const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url)),
  );
const model = domain(read("cup"));
const items = snapshot(model, read("cup-items"));
const players = items
  .filter((r) => r.key.kt === "player")
  .map((r) => project(model, r, "directory"));
const registrations = items
  .filter((r) => r.key.kt === "registration")
  .map((r) => ({
    view: project(model, r, "roster"),
    player: r.refs.player.key,
  }));
for (const r of registrations) {
  if (!players.some((p) => identity(p.key) === identity(r.player)))
    throw Error("Missing directory entry");
}
const text = JSON.stringify({ players, registrations }, null, 2) + "\n";
const file = new URL("./season.json", import.meta.url);
if (process.argv.includes("--check")) {
  if (text !== readFileSync(file, "utf8"))
    throw Error("Rebuild the season projections");
} else writeFileSync(file, text);
