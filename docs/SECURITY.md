# Security

Tool inputs come from an AI model, which may have read untrusted content. The server therefore limits what any call can do.

- The bridge script runs a fixed list of commands. No tool runs script code from the client. Requests must be plain JSON.
- `set_expression` is the one tool that takes code. Expressions calculate a value and run in After Effects' JavaScript engine, which has no
  access to files or the network. Projects with the older ExtendScript engine are refused, because it is less separated.
- There is no network port. Any program running under your user account could write a request file, as it could already change your
  projects directly.
- `AFTER_EFFECTS_MCP_ALLOWED_PATHS` limits the folders that opening, saving, importing and rendering may use.
- Files are never overwritten unless the call says so.
- Deleting project items needs `confirm: true`. Closing a project with unsaved changes needs `discardChanges: true`.
- Your open project is saved only by `save_project`, and changes can be undone in After Effects.

After Effects' setting **Allow Scripts to Write Files and Access Network** must be on. It applies to every script in After Effects, not only
to this one, so run only scripts you trust. Setup turns it on only after you say yes or pass `--allow-file-access`. The path limits are checked by the server.

## Recommendations

- Set `AFTER_EFFECTS_MCP_ALLOWED_PATHS` to your project, media and render folders. Without it, the tools can use any folder you can.
- Let your AI client ask before it runs a tool that makes changes.
- Work on a copy of the project or composition for big changes.

To report a vulnerability, follow the [security policy](../SECURITY.md).
