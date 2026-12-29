# Limitations

These come from After Effects' scripting:

- After Effects does nothing else while it renders, and the script cannot answer while a dialog is open.
- The setting **Allow Scripts to Write Files and Access Network** must be on.
- There is no undo tool. Use **Edit > Undo** in After Effects. If a call fails partway, some of its changes may remain.
- Some values cannot be read or set, such as the curves of the Curves effect and gradient colors. They are listed without a value.
- Text style applies to the whole text, not to single letters.
- Track mattes with a chosen layer need After Effects 23, and `list_fonts` needs 24.
- Preview frames can be scaled down only by whole numbers, so they can be larger than the `size` you ask for.

These are limits of this project:

- **macOS is not tested in After Effects.** CI runs the server, its simulated tests and the installer there.
- Expressions are set only in projects that use the JavaScript expression engine ([SECURITY.md](SECURITY.md)).
- Templates for the Essential Graphics panel (.mogrt), Media Encoder and the 3D model tools are not supported.
- `get_frames` returns up to 6 frames, and `list_properties` up to 400 properties.
- After Effects versions before 2022 (22.0) are not supported.

What has been tested in After Effects is in [TEST_REPORT.md](TEST_REPORT.md).
