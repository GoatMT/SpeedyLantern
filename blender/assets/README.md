# Imported and scanned Blender assets

Put each Blender asset project in a category folder here, for example `trees/` or `rocks/`. Run `npm run assets:build` from the project root. The asset pipeline exports four Meshopt-compressed render LODs and a separate bounds collision proxy for each `.blend` file.

Keep detailed visual geometry separate from purposeful collision geometry. Visible meshes prefixed `COLLISION_` are exported alone; when none exist, the pipeline makes a conservative bounds box. Do not commit raw scan captures or texture sources unless the project has room for them and their license permits distribution.

No scanned source assets are included yet. The first tree and rock sources need to be supplied or created in Blender before they can be built here.
