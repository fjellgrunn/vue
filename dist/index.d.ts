/**
 * Reactive readers for explicit Fjell projections. The server decides which
 * fields can be sent. Reject any unexpected response before it reaches a view.
 */
import { type ComputedRef, type MaybeRefOrGetter } from "vue";
import { type Key, type Projection } from "@fjell/schema";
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
export type State<T> = {
    readonly status: "idle" | "loading" | "missing";
    readonly data: null;
} | {
    readonly status: "ready";
    readonly data: T;
} | {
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
/** Supply null to deselect. A null result means this authorized record is absent. */
export declare function useFjellView(profile: unknown, request: MaybeRefOrGetter<ViewRequest | null>, load: Loader<ViewRequest>): Resource<Projection>;
/** A single strict page. Do not merge responses across parents or contexts. */
export declare function useFjellPage(profile: unknown, request: MaybeRefOrGetter<PageRequest | null>, load: Loader<Page>): Resource<readonly Projection[]>;
