<script setup lang="ts">
import { computed, ref, onScopeDispose } from "vue";
import { identity, parent, type Key } from "@fjell/schema";
import { useFjellPage, useFjellView } from "@fjell/vue";
import domain from "../fixtures/cup.json";
import season from "./season.json";

const names = { harbor: "Harbor FC", summit: "Summit FC" };
type Club = keyof typeof names;
const club = ref<Club>("harbor");
const selected = ref(0);
const racing = ref(false);
const message = ref("Try switching clubs before an older read finishes.");
const context = "practice";
const owner = computed<Key>(() => ({
  kt: "season",
  pk: "2026",
  loc: [{ kt: "team", lk: club.value }],
}));
let slow = false;
let mounted = true;
onScopeDispose(() => {
  mounted = false;
});
const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
const { state: sheet, refresh } = useFjellPage(
  domain,
  () => ({
    kind: "registration",
    parent: owner.value,
    view: "roster",
    context,
  }),
  async (query, signal) => {
    const delayed = slow;
    // Intentionally let the slow response arrive. The reader must ignore it.
    await delay(delayed ? 850 : 85);
    if (delayed && signal.aborted && mounted) {
      message.value =
        "The older response arrived last. Fjell kept the latest team on screen.";
      racing.value = false;
    }
    return season.registrations
      .map((r) => r.view)
      .filter((r) => identity(parent(r.key)) === identity(query.parent))
      .slice(query.offset, query.offset + query.limit);
  },
);
const rows = computed(() => sheet.value.data ?? []);
const current = computed(() =>
  rows.value.find((r) => r.key.pk === selected.value),
);
const { state: player } = useFjellView(
  domain,
  () => {
    const reg = current.value;
    const link =
      reg &&
      season.registrations.find(
        (r) => identity(r.view.key) === identity(reg.key),
      );
    return link ? { key: link.player, context, view: "directory" } : null;
  },
  async (q) =>
    season.players.find((p) => identity(p.key) === identity(q.key)) ?? null,
);

function choose(name: Club) {
  club.value = name;
  selected.value = 0;
  if (!racing.value)
    message.value = "Try switching clubs before an older read finishes.";
}
async function race() {
  if (racing.value) return;
  racing.value = true;
  message.value = "Requesting two team sheets. The first will arrive late.";
  const previous = club.value;
  slow = true;
  choose(previous === "harbor" ? "summit" : "harbor");
  slow = false;
  await delay(100);
  if (mounted) choose(previous);
}
</script>

<template>
  <div class="shell" :class="club">
    <header>
      <a href="https://getfjell.com/" class="brand"
        ><img src="/fjell.svg" alt="" width="32" height="32" />Fjell</a
      >
      <span>Vue 3 <b>/</b> Local example</span>
      <a class="src" href="https://github.com/fjellgrunn/vue"
        >View source
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
        >
          <path d="M2 14L14 2M3 2H14V13" /></svg
      ></a>
    </header>
    <main>
      <section class="lead">
        <div>
          <p class="label">Fjell Cup · 2026</p>
          <h1>The team sheet</h1>
          <p>
            Both clubs have a registration zero. Switch teams to see how the
            full key keeps each player on the right roster.
          </p>
        </div>
        <img
          src="/pitch.webp"
          alt="A player in red takes a shot on a pitch beside a fjord."
        />
      </section>
      <section aria-label="Team selection" class="teams">
        <button
          v-for="(name, id) in names"
          :key="id"
          :aria-pressed="club === id"
          :disabled="racing"
          @click="choose(id)"
        >
          <i :class="id"></i>{{ name }}
        </button>
      </section>
      <div class="layout">
        <section class="sheet" aria-label="Registrations">
          <div class="row heading">
            <span>Shirt</span><span>Position</span><span>Registration</span>
          </div>
          <div class="list" :aria-busy="sheet.status === 'loading'">
            <button
              v-for="r in rows"
              :key="identity(r.key)"
              class="row"
              :aria-pressed="selected === r.key.pk"
              @click="selected = Number(r.key.pk)"
            >
              <span class="shirt">{{ r.fields.shirt }}</span><strong>{{
                r.fields.position
              }}</strong
              ><span>{{ r.key.pk }} <b aria-hidden="true">→</b></span>
            </button>
            <div v-if="sheet.status === 'error'" role="alert">
              Could not load this team. <button @click="refresh">Retry</button>
            </div>
            <p v-else-if="!rows.length" role="status">
              {{
                sheet.status === "loading"
                  ? "Reading team sheet…"
                  : "No registrations"
              }}
            </p>
          </div>
        </section>
        <section
          class="detail"
          aria-label="Selected player"
          aria-live="polite"
          aria-atomic="true"
        >
          <p class="label">{{ names[club] }} · Player directory</p>
          <h2>
            {{
              player.data?.fields.name ??
              (player.status === "error" ? "Unavailable" : "Reading…")
            }}
          </h2>
          <p class="meta" v-if="current">
            Shirt {{ current.fields.shirt }} <b>·</b>
            {{ current.fields.position }}
          </p>
          <p class="meta" v-else aria-hidden="true">&nbsp;</p>
          <div class="trace" role="group" aria-label="Key from item to root">
            <div
              v-for="[name, value] in [
                ['Registration', current?.key.pk ?? '…'],
                ['Season', '2026'],
                ['Team', club],
              ]"
              :key="String(name)"
            >
              <small>{{ name }}</small><strong>{{ value }}</strong>
            </div>
          </div>
          <p class="note">
            The season belongs to the team. The registration points to a player
            with an independent key.
          </p>
        </section>
      </div>
      <section class="race">
        <button type="button" @click="race" :disabled="racing">
          {{ racing ? "Waiting for both…" : "Race two reads" }}
        </button>
        <p role="status">{{ message }}</p>
      </section>
    </main>
    <footer>
      Local projections from the synthetic Cup dataset · No remote database
    </footer>
  </div>
</template>
<style src="./style.css"></style>
