import { API_PREFIX, API_ROUTES, ApiErrorSchema, IDEMPOTENCY_HEADER, WS_PATH } from "@universe/shared";
import type { ApiRouteName } from "@universe/shared";

type Routes = typeof API_ROUTES;
type Schema = { parse(value: unknown): unknown; _input: unknown };
type Field<R, K extends string> = R extends Record<K, Schema> ? R[K]["_input"] : never;
type Result<R> = R extends { response: { parse(value: unknown): infer T } } ? T : undefined;
type Params<S> = S extends `${string}:${infer K}/${infer Tail}`
  ? Record<K, string> & Params<Tail>
  : S extends `${string}:${infer K}` ? Record<K, string> : Record<never, never>;
type Options<R extends ApiRouteName> = {
  query?: Field<Routes[R], "query">;
  signal?: AbortSignal;
} & (keyof Params<Routes[R]["path"]> extends never
  ? { params?: never }
  : { params: Params<Routes[R]["path"]> })
  & (R extends "completeQuest" | "logActivity"
    ? { body: Field<Routes[R], "body"> & { idempotencyKey: string } }
    : Field<Routes[R], "body"> extends never ? { body?: never } : { body: Field<Routes[R], "body"> });

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export async function api<R extends ApiRouteName>(
  name: R,
  ...[options]: {} extends Options<R> ? [options?: Options<R>] : [options: Options<R>]
): Promise<Result<Routes[R]>> {
  const route = API_ROUTES[name];
  const params = options?.params as Record<string, string> | undefined;
  const path = route.path.replace(/:(\w+)/g, (_, key: string) => encodeURIComponent(params?.[key] ?? ""));
  const url = new URL(API_PREFIX + path, location.origin);
  if ("query" in route && options?.query) {
    for (const [key, value] of Object.entries(route.query.parse(options.query))) {
      if (value != null) url.searchParams.set(key, String(value));
    }
  }
  const headers = new Headers();
  const body = "body" in route ? route.body.parse(options?.body) : undefined;
  if (body) headers.set("Content-Type", "application/json");
  if (body && "idempotencyKey" in body && body.idempotencyKey) {
    headers.set(IDEMPOTENCY_HEADER, body.idempotencyKey);
  }
  const response = await fetch(url, {
    method: route.method,
    headers,
    body: body && JSON.stringify(body),
    signal: options?.signal,
  });
  const json: unknown = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(json);
    throw new ApiError(response.status, error.success ? error.data.error.message : `API nicht erreichbar (${response.status})`);
  }
  return ("response" in route ? route.response.parse(json) : undefined) as Result<Routes[R]>;
}

export function socketUrl() {
  const url = new URL(WS_PATH, location.origin);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  return url;
}

export function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : "Die Anfrage konnte nicht verarbeitet werden. Bitte erneut versuchen.";
}
