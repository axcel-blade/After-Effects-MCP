import { mkdir, rm } from "node:fs/promises";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { at, compId, overwrite } from "../../schemas/common.js";
import { outputFile } from "../../utils/paths.js";
import { waitForPng } from "../../utils/png.js";
import { JOB_WAIT_S, json, READ, WRITE, type ToolContext } from "./registry.js";

const MAX_FRAMES = 6;
const FRAME_WAIT_MS = 30_000;

interface FramesResult {
  composition: string;
  width: number;
  height: number;
  frames: { at: number; path?: string; error?: string }[];
}

export function outputTools({ tool, bridge, config }: ToolContext): void {
  const finish = async (jobId: string, waitMs: number) => {
    const result = await bridge.job<object>(jobId, waitMs);
    return json(result ? { status: "done", ...result } : { status: "running", jobId, next: "Call job_status with this jobId. After Effects cannot do anything else until then." });
  };

  tool(
    "get_frames",
    `See a composition as images, with all layers and effects applied (up to ${MAX_FRAMES}). The background color is left transparent. Use it to check your work.`,
    READ,
    {
      compId,
      times: z.array(at).min(1).max(MAX_FRAMES).optional().describe("Seconds. Omit for the current time."),
      size: z.number().int().min(128).max(1920).default(960).describe("Smallest long edge in pixels. After Effects can only divide the size by whole numbers."),
    },
    async (input) => {
      const folder = bridge.previewDir();
      await mkdir(folder, { recursive: true });
      try {
        const { frames, ...info } = await bridge.call<FramesResult>("get_frames", { ...input, folder });
        const content: CallToolResult["content"] = [{ type: "text", text: JSON.stringify(info) }];
        let images = 0;
        for (const { path, ...frame } of frames) {
          // After Effects can finish writing the file after its script is done.
          const png = path ? await waitForPng(path, FRAME_WAIT_MS) : undefined;
          if (path && !png) frame.error = "After Effects did not finish this frame in time";
          content.push({ type: "text", text: JSON.stringify(frame) });
          if (!png) continue;
          images++;
          content.push({ type: "image", data: png.toString("base64"), mimeType: "image/png" });
        }
        return { content, isError: images === 0 };
      } finally {
        await rm(folder, { recursive: true, force: true }).catch(() => {});
      }
    },
  );

  tool("list_render_templates", "List the render settings and output module templates for render_composition.", READ, {}, async () =>
    json(await bridge.call("list_render_templates")),
  );

  tool(
    "render_composition",
    `Render a composition to a file. After Effects can do nothing else meanwhile. If it takes over ${JOB_WAIT_S} seconds, it returns a jobId for job_status.`,
    WRITE,
    {
      compId,
      path: z.string().describe("Absolute output path. Its extension must match the output module. For an image sequence, put [#####] in the name for the frame number."),
      outputModule: z.string().describe("Output module template from list_render_templates"),
      renderSettings: z.string().optional().describe("Render settings template. Default: After Effects' own default."),
      range: z.object({ start: at, duration: z.number().positive() }).optional().describe("Seconds. Default: the whole composition."),
      overwrite,
    },
    async ({ path, overwrite, ...input }) => {
      const { jobId } = await bridge.call<{ jobId: string }>("render_composition", { ...input, path: await outputFile(path, config, { overwrite }) });
      return finish(jobId, JOB_WAIT_S * 1000);
    },
  );

  tool(
    "job_status",
    "Check a render that continues in the background.",
    READ,
    { jobId: z.string().regex(/^[\w-]+$/), wait: z.number().int().min(0).max(JOB_WAIT_S).default(0).describe("Seconds to wait for it to finish") },
    async ({ jobId, wait }) => finish(jobId, wait * 1000),
  );
}
