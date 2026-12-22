import "server-only";

import { AccessTokenError } from "@auth0/nextjs-auth0/errors";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import createClient from "openapi-fetch";
import { cache } from "react";

import { getAuth0, signInPath } from "@/lib/auth0";
import { findRoom, type NewDevice, type NewDeviceErrors } from "@/lib/devices";
import { type StrainOption, yeastRange, type YeastStatus, yeastStatus } from "@/lib/yeast";

import type { components, paths } from "./schema";

export type Device = components["schemas"]["DevicePublic"];
export type Reading = components["schemas"]["ReadingPublic"];
export type Metric = components["schemas"]["Metric"];
export type Batch = components["schemas"]["BatchPublic"];
export type BatchCreate = components["schemas"]["BatchCreate"];
export type BatchDetail = components["schemas"]["BatchDetail"];
export type AskTurn = components["schemas"]["AskTurn"];
export type RecipeDetail = components["schemas"]["RecipeDetail"];
export type FermentableType = components["schemas"]["FermentableType"];
export type Yeast = components["schemas"]["Yeast"];
export type Hop = components["schemas"]["Hop"];
export type YeastFit = components["schemas"]["YeastFit"];
export type TemperatureNote = components["schemas"]["TemperatureNote"];
export type ReadingBucket = components["schemas"]["ReadingBucket"];
export type BucketSize = components["schemas"]["BucketSize"];

// A 401 this soon after sign-in means the backend rejects tokens Auth0 just issued (wrong AUTH_ISSUER or
// AUTH_AUDIENCE), not that the session aged out. Redirecting would loop through Auth0 silently.
const FRESH_SESSION_S = 60;

/**
 * Typed backend client acting as the signed-in user: forwards their access token, so the backend scopes
 * every row to them. Server-only: the token must never reach the browser or a `NEXT_PUBLIC_*` variable.
 * Reads env at request time (not build time) so one Docker image works everywhere.
 * No session, an expired token or a backend 401 redirects to sign-in; nothing is cached across calls (one client per user).
 */
export async function getApi() {
  await connection();
  const baseUrl = process.env.API_URL;
  if (!baseUrl) throw new Error("API_URL must be set");

  let token: string;
  try {
    ({ token } = await getAuth0().getAccessToken());
  } catch (error) {
    if (!(error instanceof AccessTokenError)) throw error;
    redirect(signInPath("/"));
  }

  const client = createClient<paths>({
    baseUrl,
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  client.use({
    async onResponse({ response }) {
      if (response.status !== 401) return;
      const session = await getAuth0().getSession();
      if (session && Date.now() / 1000 - session.internal.createdAt < FRESH_SESSION_S) {
        console.error("Backend rejected a freshly issued user token: check AUTH_ISSUER / AUTH_AUDIENCE");
        throw new Error("Backend rejects new user tokens");
      }
      redirect(signInPath("/"));
    },
  });
  return client;
}

/** All of the user's devices at the route's max limit; a device beyond the first 500 by name is missing. */
export async function listDevices(): Promise<Device[]> {
  const api = await getApi();
  const devices = await api.GET("/api/v1/devices", { params: { query: { limit: 500 } } });
  if (devices.error) throw new Error("Failed to load data from the API");
  return devices.data;
}

// `cache()` below: `generateMetadata` and the page body read the same row in one request, one API call.

/** No GET /devices/{id}: find in `listDevices()`. */
export const findDevice = cache(async (id: number): Promise<Device | undefined> => {
  return (await listDevices()).find((d) => d.id === id);
});

/** A batch; `undefined` when it is missing or another user's (the API answers 404 for both). */
export const loadBatch = cache(async (id: number): Promise<BatchDetail | undefined> => {
  const api = await getApi();
  const result = await api.GET("/api/v1/batches/{batch_id}", { params: { path: { batch_id: id } } });
  if (result.response.status === 404) return undefined;
  if (result.error) throw new Error("Failed to load data from the API");
  return result.data;
});

/** A recipe; `undefined` when it is missing or another user's. */
export const loadRecipe = cache(async (id: number): Promise<RecipeDetail | undefined> => {
  const api = await getApi();
  const result = await api.GET("/api/v1/recipes/{recipe_id}", { params: { path: { recipe_id: id } } });
  if (result.response.status === 404) return undefined;
  if (result.error) throw new Error("Failed to load data from the API");
  return result.data;
});

/** The yeast catalog, in its file's order. */
export async function listYeasts(): Promise<Yeast[]> {
  const api = await getApi();
  const yeasts = await api.GET("/api/v1/yeasts");
  if (yeasts.error) throw new Error("Failed to load data from the API");
  return yeasts.data;
}

/** The hop catalog, in its file's order. */
export async function listHops(): Promise<Hop[]> {
  const api = await getApi();
  const hops = await api.GET("/api/v1/hops");
  if (hops.error) throw new Error("Failed to load data from the API");
  return hops.data;
}

/** The catalog cut to what the batch form renders. */
export async function listStrainOptions(): Promise<StrainOption[]> {
  return (await listYeasts()).map(({ id, name, temperature_min_c, temperature_max_c }) => ({
    id,
    name,
    temperature_min_c,
    temperature_max_c,
  }));
}

/** A batch's yeast status and when its newest temperature reading was taken (`null`: it has none). */
export type BatchYeastStatus = { status: YeastStatus; lastReadingAt: string | null };

/** Each batch's detail (summary and newest reading per metric), in `ids` order: one `GET /batches/{id}` per id. */
export async function batchDetails(ids: readonly number[]): Promise<BatchDetail[]> {
  const api = await getApi();
  return Promise.all(
    ids.map(async (id) => {
      const result = await api.GET("/api/v1/batches/{batch_id}", { params: { path: { batch_id: id } } });
      if (result.error) throw new Error("Failed to load data from the API");
      return result.data;
    }),
  );
}

/** Each batch's yeast status by id; a batch without one (ended, no range, or no status) is missing. */
export async function yeastStatuses(
  batches: readonly Batch[],
  now: Date,
): Promise<Map<number, BatchYeastStatus>> {
  // Only a running batch with a range can have a status, so only those need the detail (its newest reading).
  const details = await batchDetails(
    batches.filter((b) => b.ended_at === null && yeastRange(b) !== null).map((b) => b.id),
  );
  const statuses = new Map<number, BatchYeastStatus>();
  for (const detail of details) {
    const status = yeastStatus(detail, now);
    const temperature = detail.metrics.find((m) => m.metric === "temperature_c");
    if (status !== null) statuses.set(detail.id, { status, lastReadingAt: temperature?.latest_recorded_at ?? null });
  }
  return statuses;
}

/**
 * The location id to save a device with: the picked room, a typed room created first, or `null` for an
 * `in_vessel` device. Here, not in a `"use server"` file, where every export is a public endpoint.
 */
export async function resolveRoom(
  device: NewDevice,
): Promise<{ locationId: number | null } | { errors: NewDeviceErrors }> {
  if ("locationId" in device) return { locationId: device.locationId };
  if (!("newRoom" in device)) return { locationId: null };
  const api = await getApi();
  const room = await api.POST("/api/v1/locations", { body: { name: device.newRoom } });
  // A 409 is a room the user already has (names ignore case), typed again or left by a save that failed
  // after creating it: use that room, so a retry never fails on the room.
  if (room.response.status === 409) {
    const list = await api.GET("/api/v1/locations", { params: { query: { limit: 500 } } });
    if (list.error) throw new Error("Failed to load data from the API");
    const existing = findRoom(list.data, device.newRoom);
    if (!existing) return { errors: { newRoom: "You already have a room with this name. Pick it from the list." } };
    return { locationId: existing.id };
  }
  if (room.response.status === 422) return { errors: { newRoom: "The API refused this room name." } };
  if (room.error) throw new Error("Failed to save to the API");
  return { locationId: room.data.id };
}
