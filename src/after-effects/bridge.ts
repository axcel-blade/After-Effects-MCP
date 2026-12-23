import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const PROTOCOL = 1;
const POLL_MS = 50;
/** The bridge script writes status.json every 2 seconds. */
const HEARTBEAT_MAX_AGE_S = 15;
const STALE_RESPONSE_MS = 3_600_000;
const STALE_JOB_MS = 7 * 24 * 3_600_000;

export class BridgeError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

interface Response {
  ok: boolean;
  result?: unknown;
  error?: { code: string; message: string };
}

/** Talks to the bridge script in After Effects through request and response files. */
export class Bridge {
  private cleaned = false;

  constructor(
    private readonly dir: string,
    private readonly timeoutMs: number,
  ) {}

  /** A new folder the bridge script can write previews into. The caller removes it. */
  previewDir(): string {
    return join(this.dir, "previews", randomUUID());
  }

  async call<T>(command: string, params: object = {}, timeoutMs = this.timeoutMs): Promise<T> {
    await this.checkScript();
    await this.removeStaleResponses();

    const requests = join(this.dir, "requests");
    await mkdir(requests, { recursive: true });
    // The bridge script runs requests in file name order.
    const id = `${String(Date.now()).padStart(15, "0")}-${randomUUID()}`;
    const requestPath = join(requests, `${id}.json`);
    const responsePath = join(this.dir, "responses", `${id}.json`);

    const expiresAt = Math.ceil((Date.now() + timeoutMs) / 1000);
    // Rename so the bridge script never sees a half-written file.
    const temp = join(requests, `${id}.tmp`);
    await writeFile(temp, toAscii(JSON.stringify({ command, params, expiresAt })), "utf8");
    await rename(temp, requestPath);

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const text = await readIfExists(responsePath);
      if (text !== undefined) {
        await rm(responsePath, { force: true });
        return unwrap<T>(text);
      }
      await sleep(POLL_MS);
    }

    // Removing the file succeeds only if the bridge script never claimed it.
    const withdrawn = await rm(requestPath).then(
      () => true,
      () => false,
    );
    throw withdrawn
      ? new BridgeError("TIMEOUT", `After Effects was busy for ${timeoutMs / 1000}s and did not start "${command}". Nothing was changed.`)
      : new BridgeError(
          "OUTCOME_UNKNOWN",
          `"${command}" started but did not finish within ${timeoutMs / 1000}s. A dialog may be open in After Effects, waiting for the user. The change may still complete; check the project before trying again.`,
        );
  }

  /** A response that arrives after its call timed out is never read. */
  private async removeStaleResponses(): Promise<void> {
    if (this.cleaned) return;
    this.cleaned = true;
    for (const folder of ["responses", "jobs"]) {
      const dir = join(this.dir, folder);
      for (const name of await readdir(dir).catch(() => [])) {
        const path = join(dir, name);
        const info = await stat(path).catch(() => undefined);
        const maxAge = folder === "jobs" ? STALE_JOB_MS : STALE_RESPONSE_MS;
        if (info && Date.now() - info.mtimeMs > maxAge) await rm(path, { force: true }).catch(() => {});
      }
    }
  }

  /** Waits for a background job. Returns undefined if it is still running. */
  async job<T>(id: string, waitMs: number): Promise<T | undefined> {
    const deadline = Date.now() + waitMs;
    do {
      const text = await readIfExists(join(this.dir, "jobs", `${id}.json`));
      if (text !== undefined) return unwrap<T>(text);
      await sleep(POLL_MS * 4);
    } while (Date.now() < deadline);
    // The script marks itself busy before it answers with a job id, and writes the result before it clears that.
    const busy = /"busy"/.test((await readIfExists(join(this.dir, "status.json"))) ?? "");
    const text = await readIfExists(join(this.dir, "jobs", `${id}.json`));
    if (text !== undefined) return unwrap<T>(text);
    if (!busy) throw new BridgeError("JOB_NOT_FOUND", "There is no such job. After Effects may have been closed before it finished.");
    return undefined;
  }

  private async checkScript(): Promise<void> {
    // The heartbeat is rewritten in place, so a read can catch it empty; try again before giving up.
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt > 0) await sleep(100);
      const text = await readIfExists(join(this.dir, "status.json"));
      let status: { protocol?: number; time?: number; busy?: string };
      try {
        status = JSON.parse(text ?? "") as typeof status;
      } catch {
        continue;
      }
      if (status.busy) {
        throw new BridgeError("BUSY", `After Effects is ${status.busy} and cannot do anything else. Check with job_status. If After Effects was closed during this, start it again.`);
      }
      if (Date.now() / 1000 - (status.time ?? 0) > HEARTBEAT_MAX_AGE_S) break;
      if (status.protocol !== PROTOCOL) {
        throw new BridgeError("VERSION_MISMATCH", "The bridge script in After Effects and this server are different versions. Run install-bridge again and restart After Effects.");
      }
      return;
    }
    throw new BridgeError(
      "NOT_CONNECTED",
      "The bridge script is not answering. Start After Effects and close any dialog in it. The setting Preferences > Scripting & Expressions > Allow Scripts to Write Files and Access Network must be on; install-bridge --allow-file-access turns it on while After Effects is closed. If it is on, install the script with install-bridge and restart After Effects.",
    );
  }
}

/** ExtendScript evaluates the text, and characters such as U+2028 are not allowed in its strings. */
const toAscii = (json: string) => json.replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

/** The result in an answer file, or its error. */
function unwrap<T>(text: string): T {
  const response = JSON.parse(text) as Response;
  if (response.ok) return response.result as T;
  throw new BridgeError(response.error?.code ?? "AFTER_EFFECTS_ERROR", response.error?.message ?? "Unknown error");
}

async function readIfExists(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    // Windows reports EBUSY or EPERM while the bridge script is still moving the file.
    if (code === "ENOENT" || code === "EBUSY" || code === "EPERM" || code === "EACCES") return undefined;
    throw error;
  }
}
