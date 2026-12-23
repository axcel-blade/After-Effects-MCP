import js from "@eslint/js";
import tseslint from "typescript-eslint";

const extendScript = Object.fromEntries(
  [
    "$", "app", "File", "Folder", "Shape", "MarkerValue", "KeyframeEase", "ImportOptions", "ImportAsType", "CloseOptions", "PREFType",
    "CompItem", "FolderItem", "SolidSource", "PlaceholderSource", "TextLayer", "ShapeLayer", "CameraLayer", "LightLayer",
    "BlendingMode", "TrackMatteType", "MaskMode", "ParagraphJustification", "PropertyType", "PropertyValueType",
    "KeyframeInterpolationType", "RQItemStatus",
  ].map((name) => [name, "readonly"]),
);

export default tseslint.config(
  { ignores: ["dist/**/*.js", "node_modules/**", "release/**", "site/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ["src/**"], rules: { "no-console": ["error", { allow: ["error"] }] } },
  {
    // The built script is one ES3 file inside a function, so lint it as a whole.
    files: ["dist/after-effects-mcp.jsx"],
    languageOptions: { ecmaVersion: 3, sourceType: "script", globals: extendScript },
    rules: { "@typescript-eslint/no-unused-vars": ["error", { caughtErrors: "none" }], "no-var": "off", "no-prototype-builtins": "off", "no-useless-escape": "off" },
  },
  { files: ["**/*.mjs"], languageOptions: { globals: { console: "readonly", process: "readonly", Buffer: "readonly" } } },
);
