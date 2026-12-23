import { z } from "zod";
import { at, color, compId, discardChanges, itemId, label, name, overwrite } from "../../schemas/common.js";
import { inputFile, outputFile } from "../../utils/paths.js";
import { DESTRUCTIVE, json, READ, WRITE, type ToolContext } from "./registry.js";

const folderId = z.number().int().min(0).optional();
const size = z.number().int().min(4).max(30_000);
const frameRate = z.number().min(1).max(999);
const duration = z.number().positive().max(10_800).describe("Seconds");
const PROJECT_EXTENSIONS = [".aep", ".aepx", ".aet"];

export function projectTools({ tool, bridge, config }: ToolContext): void {
  tool("after_effects_status", "Check the connection. Returns the After Effects version, open project and open composition.", READ, {}, async () =>
    json(await bridge.call("status", {}, 10_000)),
  );

  tool(
    "create_project",
    "Create a new project file (.aep) and open it. Closes the open project.",
    DESTRUCTIVE,
    { path: z.string().describe("Absolute path"), overwrite, discardChanges },
    async ({ path, overwrite, discardChanges }) =>
      json(await bridge.call("create_project", { path: await outputFile(path, config, { extension: ".aep", overwrite }), discardChanges })),
  );

  tool(
    "open_project",
    "Open a project file (.aep, .aepx or .aet). Closes the open project.",
    DESTRUCTIVE,
    { path: z.string().describe("Absolute path"), discardChanges },
    async ({ path, discardChanges }) => json(await bridge.call("open_project", { path: inputFile(path, config, PROJECT_EXTENSIONS), discardChanges })),
  );

  tool(
    "save_project",
    "Save the project, or save it under a new path and continue there.",
    WRITE,
    { path: z.string().optional().describe("Absolute .aep path for Save As"), overwrite },
    async ({ path, overwrite }) =>
      json(await bridge.call("save_project", path ? { path: await outputFile(path, config, { extension: ".aep", overwrite }) } : {})),
  );

  tool(
    "list_items",
    "List the compositions, footage, solids and folders in the Project panel, with ids.",
    READ,
    {
      query: z.string().optional().describe("Part of the name"),
      folderId: folderId.describe("Only items directly in this folder; 0 is the top level"),
      type: z.enum(["composition", "footage", "solid", "placeholder", "folder"]).optional(),
      limit: z.number().int().min(1).max(500).default(100),
      offset: z.number().int().min(0).default(0),
    },
    async (input) => json(await bridge.call("list_items", input)),
  );

  tool(
    "import_files",
    "Import video, audio, image, Photoshop, Illustrator and project files. The files stay where they are.",
    WRITE,
    {
      paths: z.array(z.string()).min(1).max(100).describe("Absolute file paths"),
      folderId: folderId.describe("Folder to import into. Default: the top level."),
      imageSequence: z.boolean().default(false).describe("Import a numbered image series as one clip; give only its first file"),
      as: z
        .enum(["footage", "composition", "composition_cropped"])
        .optional()
        .describe("For layered Photoshop and Illustrator files: one flat image, or a composition with its layers (cropped keeps each layer's own size)"),
    },
    async ({ as, ...input }) =>
      json(
        await bridge.call("import_files", {
          ...input,
          as: as && { footage: "FOOTAGE", composition: "COMP", composition_cropped: "COMP_CROPPED_LAYERS" }[as],
          paths: input.paths.map((p) => inputFile(p, config)),
        }),
      ),
  );

  tool("create_folder", "Create a folder in the Project panel.", WRITE, { name, parentId: folderId }, async (input) =>
    json(await bridge.call("create_folder", input)),
  );

  tool(
    "update_item",
    "Rename, move, comment on or label a project item, change the frame rate of footage, or replace its file. Only the given fields change.",
    WRITE,
    {
      id: itemId,
      name: name.optional(),
      folderId: folderId.describe("Folder to move it to; 0 is the top level"),
      comment: z.string().max(5000).optional(),
      label: label.optional(),
      frameRate: frameRate.optional().describe("Play footage at this frame rate"),
      path: z.string().optional().describe("Absolute path of a file that replaces the footage everywhere it is used"),
    },
    async ({ path, ...input }) => json(await bridge.call("update_item", { ...input, path: path && inputFile(path, config) })),
  );

  tool(
    "delete_items",
    "Delete items from the project. Their layers also disappear from every composition, and a folder is deleted with its contents. Files on disk stay. Ask the user first, then pass confirm: true.",
    DESTRUCTIVE,
    { ids: z.array(itemId).min(1).max(200), confirm: z.literal(true) },
    async ({ ids }) => json(await bridge.call("delete_items", { ids })),
  );

  tool(
    "create_composition",
    "Create a composition and open it.",
    WRITE,
    {
      name,
      width: size.default(1920),
      height: size.default(1080),
      frameRate: frameRate.default(30),
      duration: duration.default(10),
      background: color.optional().describe('Such as "#101820"'),
      folderId,
    },
    async (input) => json(await bridge.call("create_composition", input)),
  );

  tool(
    "update_composition",
    "Change a composition's settings, work area or current time. Only the given fields change. Layers keep their size and length.",
    WRITE,
    {
      compId,
      name: name.optional(),
      width: size.optional(),
      height: size.optional(),
      frameRate: frameRate.optional(),
      duration: duration.optional(),
      background: color.optional(),
      motionBlur: z.boolean().optional().describe("Show motion blur for the layers that have it on"),
      workArea: z.object({ start: at, duration }).optional(),
      time: at.optional().describe("Move the current time here"),
    },
    async (input) => json(await bridge.call("update_composition", input)),
  );

  tool(
    "duplicate_composition",
    "Copy a composition. Do this before a big change. Nested compositions are shared, not copied.",
    WRITE,
    { compId, name: name.optional() },
    async (input) => json(await bridge.call("duplicate_composition", input)),
  );

  tool("open_composition", "Show a composition in After Effects. Later calls without a compId use it.", WRITE, { compId: itemId }, async (input) =>
    json(await bridge.call("open_composition", input)),
  );

  tool(
    "get_composition",
    "Describe a composition: its settings, its layers from top to bottom with ids, and the selected layers.",
    READ,
    { compId, limit: z.number().int().min(1).max(500).default(100), offset: z.number().int().min(0).default(0) },
    async (input) => json(await bridge.call("get_composition", input)),
  );
}
