#!/usr/bin/env node
/**
 * GoodNews Baby private Storage authorization check.
 * STAGING ONLY. Uses Account B's own Supabase access token and makes one GET
 * request for Account A's known private memory-media object. Does not mutate data.
 *
 * Run from repository root:
 *   node platform/scripts/test-private-memory-storage.mjs
 */
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const projectUrl = "https://qjptrkmsfgiwgilkycbd.supabase.co";
const bucket = "memory-media";
const objectPath =
  "61726bb8-3a78-4120-9c78-609f592a5be1/fe53f34d-8a45-482f-adb7-3e8271091717/0910ab6e-cd5e-461a-809a-bac1faee7855-82822.jpg";

const rl = createInterface({ input: stdin, output: stdout });
try {
  const anonKey = (await rl.question("Staging anon/publishable API key: ")).trim();
  const accessToken = (await rl.question("Account B access token (input stays local): ")).trim();

  if (!anonKey || !accessToken) {
    console.error("Both values are required. Nothing was requested.");
    process.exitCode = 2;
  } else {
    const url = `${projectUrl}/storage/v1/object/authenticated/${bucket}/${objectPath}`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });

    console.log(`HTTP ${response.status} ${response.statusText}`);
    if (response.ok) {
      console.log("FAIL: Account B downloaded the private object. Investigate Storage RLS immediately.");
      console.log(`Downloaded bytes: ${(await response.arrayBuffer()).byteLength}`);
      process.exitCode = 1;
    } else if (response.status === 401 || response.status === 403) {
      console.log("PASS: Account B was denied access to the private object.");
    } else {
      console.log("INCONCLUSIVE: this status is not a clear authorization denial.");
      console.log((await response.text()).slice(0, 500));
      process.exitCode = 2;
    }
  }
} catch (error) {
  console.error("TEST ERROR:", error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
} finally {
  rl.close();
}
