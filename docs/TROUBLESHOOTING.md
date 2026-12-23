# Troubleshooting

Start with `scripts\diagnostics.ps1` (macOS: `./scripts/diagnostics.sh`). It checks the bridge script and the connection.

| Error | Meaning | What to do |
|---|---|---|
| `NOT_CONNECTED` | After Effects is closed or shows a dialog, its scripts may not write files, or the bridge script is not installed | Start After Effects and close any dialog. Then check the [setup](INSTALLATION.md#set-up-after-effects). |
| `VERSION_MISMATCH` | The script and server are from different versions | Run `pnpm install-bridge` and restart After Effects. |
| `BUSY` | After Effects is rendering | Wait, and check with `job_status`. |
| `TIMEOUT` | After Effects was busy and never started the call. Nothing was changed. | Try again when After Effects is idle. |
| `OUTCOME_UNKNOWN` | The call started but did not finish in time | Look for an open dialog. Check the project before trying again, because the change may still complete. |
| `UNSAVED_CHANGES` | Opening another project would lose work | Save the project, or pass `discardChanges: true`. |
| `NO_COMPOSITION` | No composition is open | Open one, or give a `compId`. |
| `ITEM_NOT_FOUND`, `LAYER_NOT_FOUND` | It was deleted, or the id is from another project | Call `list_items` or `get_composition` again. |
| `PROPERTY_NOT_FOUND` | A step in the path does not exist | Look it up with `list_properties`. |
| `HAS_KEYFRAMES` | The property is animated, so it has no single value | Use `set_keyframes`, or `delete_keyframes` first. |
| `LOCKED` | The layer is locked | Unlock it with `update_layers`. |
| `EXPRESSION_ERROR` | After Effects could not run the expression. The old one was kept. | Fix the expression. |
| `EXPRESSION_ENGINE` | The project uses the legacy ExtendScript engine | Change it in **File > Project Settings > Expressions**. |
| `FONT_NOT_FOUND`, `EFFECT_NOT_FOUND` | It is not installed, or the name is not the right kind | Use `list_fonts` or `list_effects`. |
| `RENDER_FAILED` | The render was stopped or After Effects reported an error | Check that the output module fits the file extension and the disk has space. |
| `JOB_NOT_FOUND` | After Effects was closed before the render finished, or the job is older than a week | Render again. |
