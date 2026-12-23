import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

/** Every complete PNG ends with this chunk. */
const END = Buffer.from("0000000049454e44ae426082", "hex");

/** Reads a PNG that another program is still writing. Returns undefined if it is not complete in time. */
export async function waitForPng(path: string, timeoutMs: number): Promise<Buffer | undefined> {
  const deadline = Date.now() + timeoutMs;
  do {
    const data = await readFile(path).catch(() => undefined);
    if (data?.subarray(-END.length).equals(END)) return data;
    await sleep(50);
  } while (Date.now() < deadline);
  return undefined;
}
