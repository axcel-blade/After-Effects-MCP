# Supported features

No feature has been tested in the real After Effects yet ([TEST_REPORT.md](TEST_REPORT.md)). Every input is listed in [TOOLS.md](TOOLS.md).

| Feature | Tools |
|---|---|
| Connection | `after_effects_status` |
| Projects | `create_project`, `open_project`, `save_project` |
| Project items and import | `list_items`, `import_files`, `create_folder`, `update_item`, `delete_items` |
| Compositions | `create_composition`, `update_composition`, `duplicate_composition`, `open_composition`, `get_composition` |
| Layers | `add_layer`, `update_layers`, `duplicate_layers`, `delete_layers`, `split_layer`, `precompose_layers` |
| Text and fonts | `set_text`, `list_fonts` |
| Shapes and masks | `add_shape`, `add_mask` |
| Properties, keyframes and expressions | `list_properties`, `get_property`, `set_properties`, `set_keyframes`, `delete_keyframes`, `set_expression`, `update_property`, `remove_property` |
| Effects | `list_effects`, `apply_effect` |
| Markers | `list_markers`, `add_markers`, `delete_markers` |
| Frames and rendering | `get_frames`, `list_render_templates`, `render_composition`, `job_status` |

What it cannot do is in [LIMITATIONS.md](LIMITATIONS.md).
