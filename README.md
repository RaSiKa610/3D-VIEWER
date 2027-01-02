# Bluaxoon Studio

Inspect OBJ, GLB, STL, PLY and FBX models in your browser or turn a floor plan image into a 3D wall layout. Try the headphones on the home page without uploading a file. Drag to rotate, change the finish, toggle wireframe, or expand the sample to select individual parts in the viewer.

Built with **React 19**, **Vite**, **Three.js (React Three Fiber / Drei)**, **Express**, and **Python (OpenCV & NumPy)**.

---

## 🌟 Key Features

### 1. Interactive 3D Model Inspector (`/viewer`)
* **Supported formats** include OBJ up to 256 MiB, plus GLB, STL, PLY and FBX up to 30 MiB each. Choose a single file or drag it into either viewer pane. The browser loads the STL, PLY and FBX parsers on demand.
  * **OBJ and GLB** — Use a self-contained GLB for textures. OBJ material libraries and separate images are ignored. OBJ files above 30 MiB load in a background worker as a single indexed mesh with smooth normals, without groups, material slots, vertex colors or UVs.
  * **STL** — Open binary or ASCII triangle meshes. Separate named solids in ASCII STL appear as separate parts.
  * **PLY** — Open binary or ASCII meshes with triangle or quad faces and optional vertex colors. A file containing only vertices opens as a point cloud. Orbit, camera presets, comparison, screenshots and saved views work for point clouds. Mesh editing, measurements, AR and GLB export require faces.
  * **FBX** — Open compatible binary or ASCII mesh files with embedded images. External texture paths are ignored to keep loading local. The viewer can play the first animation clip. GLB export takes a static snapshot of the current pose and omits the rig and animations.
* **Auto-Normalization**: Automatically scales, centers, and offsets complex models for immediate canvas alignment.
* **Compare models** opens a second pane beside the current model, or below it on phones. Drop a supported model into B, choose a file, or try the cobalt headphones. Drag, pan or zoom either model to move both. Toggle **Linked** for independent cameras and **Independent** to match B to A again. **Reset** fits both views. **Wireframe** affects both panes during comparison. Use **Remove** to change B, or **Exit** or Escape to return to A with your edits and original camera intact.
  * Comparison fits each model to its longest side. Objects can look equally large despite different physical dimensions. Check the original X × Y × Z bounds, mesh, vertex and triangle counts below each pane. GLB dimensions are in meters and other formats use file units. The triangle difference compares the entire models, including hidden parts.
  * Both panes share one WebGL canvas and lighting. Animations pause and measurement and label overlays are hidden while comparing. Files stay local. Comparison is temporary and B is excluded from project saves.
* **Save and restore projects** with the **Project** button beside the model name. **Save project** downloads a small `.bluaxoon.json` file. Keep the original model alongside it. To resume, open the original model, choose **Project → Restore project**, select the JSON and confirm. For the headphones, reopen the sample with its original finish. Renaming an uploaded model is fine. A different model, an unsupported version or an invalid project leaves the current view unchanged.
  * Projects include camera position, target and lock, lighting, wireframe, hidden and isolated parts, cuts or separation, material edits, saved labels and notes, label visibility, animation time and playback, measurement units, snapping and the active measurement. Save while **Measure** is open to keep its points. Auto-rotation stops on restore. Temporary selections and drafts are excluded.
  * Saving is manual. Project files contain the model name and notes in plain text. They exclude model geometry and textures. Files stay on your device. The viewer checks uploaded model contents in 4 MiB chunks using Web Crypto on HTTPS or localhost. Project JSON is limited to 2 MiB.
* **Mesh inspection**: Click a part to highlight it and see its name, vertex count and triangle count. Counts use the loaded geometry, so an OBJ can have duplicate vertices. Click the same part, click empty space or press Escape to clear the selection. Large OBJ scans load as one selectable mesh.
* **Measure** works locally on the paused model. Use **Done** or Escape to exit. Screenshots include the current reading and saved projects restore the measurement mode and selection.
  * **Distance** uses two surface points. **Angle** uses three, with the second as the vertex and an arc showing the measured angle. Drag to rotate between picks, or enable **Snap to nearest vertex** for precise corners. The next pick starts a new measurement. Use Undo or Clear to correct it.
  * **Area** sums the triangle surface areas of the visible parts. **Volume** sums their enclosed volumes. Pick a part on the model to measure it alone, then pick it again to return to the total. The scope menu also lists up to 500 visible parts. Hidden parts are excluded. Cross-sections are visual, so both modes measure complete parts on both sides of the cut. Square and cubic units follow **Show in**.
  * Volume requires each mesh to form a closed surface with consistent face winding. An unmatched or repeated edge makes volume unavailable and the viewer identifies the affected part. Parts and instances count separately, including overlaps. Results are estimates from mesh triangles. The tool does not detect self-intersections or combine overlapping solids.
* **Scale and units** come from the original model before fitting it to the viewer. GLB uses meters. For OBJ, STL, PLY and FBX, set the file unit only if you know the scale used during export. **Show in** converts lengths to mm, cm, m, inches or feet. The sample uses model units. X, Y and Z show the initial axis-aligned bounds, which can include empty space around rotated parts.
* **Exploded view** separates the existing rigid meshes in a loaded model. Choose **Auto** or an axis, then adjust **Separation**. **Reassemble** and **Measure** both restore the original positions. Animation pauses while the parts are separated. Auto estimates directions from mesh bounds, so parts can overlap. Instances of one mesh move together. Single meshes, skinned models and OBJ scans loaded as one mesh above 30 MiB cannot be separated.
* **Cross-section** cuts an assembled model along X, Y or Z, including single-mesh files. **Cut position** runs from the minimum to the maximum of the initial model bounds. **Flip** reveals the opposite side at the same position. Flat axes are disabled. The cut leaves open edges and preserves the original file. **Measure** holds the cut in place and picks only visible surfaces and vertices. **Show full model** removes the cut. Cross-section pauses animation and switches off exploded view.
* **Parts** opens a searchable model hierarchy. Expand groups or search by part or group name. Press Enter to select the first result. Click a row to select its mesh, then use the focus icon to frame it. Picking a mesh in the viewer reveals its row in the open list. Names repeated in the file are numbered in the list. Large models show 100 rows per page.
* **Part visibility** works on models with multiple meshes. Toggle the eye beside a row, or select a part and choose **Hide** or **Isolate** on the canvas. Selecting a hidden part reveals it and leaves isolation. **Exit isolation** returns to the previous set of visible parts. **Show all** clears all hides and isolation while keeping your cut or exploded view. Hidden parts stay out of measurements and screenshots. Statistics still describe the whole file. The last visible mesh cannot be hidden. Instances of the same mesh act as a single part.
* **Undo and redo** beside **Parts** track the last 50 material, part visibility, isolation and annotation edits. Each slider drag counts once. Use Ctrl/⌘+Z to undo and Ctrl/⌘+Shift+Z or Ctrl+Y to redo. Text fields keep their normal shortcuts. A new edit discards redo. Camera changes, selections, measurements and display settings stay outside history. Opening another model or restoring a project starts a fresh history.
* **Material editor** lets you select a mesh and choose **Material** to preview swatches, a custom hex color, roughness and metalness. Click another part to switch directly. For a multi-material mesh, the clicked face sets the initial slot. Colors tint existing textures and vertex colors. Changing the finish on an OBJ or unlit mesh uses a lit material. **Done** keeps the current look for screenshots. **Reset part** restores all slots on that mesh and **Reset all materials** restores the whole model. Changes stay in this viewer session and clear when you reload or open another file.
* **3D annotations** let you pin a title, color and optional note to a model surface. Choose **Annotate**, click a point and select **Save**. Click a label to edit it or use the list to edit and delete labels. **Done** keeps titles visible as you rotate or explode the model, even through other surfaces. Hiding or cutting away a part hides its pins. The eye button toggles all labels, and measuring hides them temporarily. Screenshots include visible titles. Notes stay in the viewer. Reloading or opening another model clears all annotations.
* **Premium Presentation Controls**:
  * **Rendering Modes**: Toggle between photorealistic solid meshes and high-fidelity wireframe blueprints.
  * **Display → Lighting & background** lets you adjust exposure, key light strength, direction and color. Softbox runs locally. City, Sunset, Night, Dawn, Warehouse and Studio fetch HDR reflections online. Ground shadows start off and pause for cross-sections, exploded views and AR. Unlit materials may ignore the key light.
  * Choose Studio, Solid, Gradient or Transparent under **Background**. Screenshots include the chosen background without the grid or checkerboard. Transparent preserves PNG transparency. Projects save these settings, and comparison uses the same lighting for both models. Point clouds have background controls only.
  * **Camera**: Drag to orbit, right-drag to pan and scroll to zoom. Focus Selected centers the camera on a part. Reset Camera frames the whole model and stops rotation. Lock Camera freezes the view while keeping mesh selection available.
  * **Views** opens the camera presets at the top of the canvas. Front (+Z), Back (−Z), Left (−X), Right (+X), Top (+Y), Bottom (−Y) and Isometric use orthographic projection. They frame the model with parallel edges and stop auto-rotation. Directions follow the viewer axes, so the visual front depends on how the model was exported. Orbit, zoom, measure, focus and annotate as usual. **Perspective** or **Reset camera** returns to the original perspective. Project files preserve the projection and zoom. In comparison mode the preset applies to both panes, including when their cameras move independently.
  * **Animation**: Animated GLB and FBX models play their first clip. Pause holds the current pose and Play resumes it.
* **High-Res Export**: Capture and download high-resolution screenshots (`PNG`) of the canvas directly from the browser.
* **360° video** creates a silent 1280 × 720 WebM at 24 fps in your browser. Use Chrome or Edge with VP8 WebCodecs support on localhost or HTTPS. Choose a direction and set either duration (2–20 seconds) or speed (18–180°/s). The other setting updates to fit exactly one turn, rounded to the nearest frame. Choose **Create video**, preview the loop and select **Download WebM**.
  * The model rotates around its vertical axis under fixed lights. The camera keeps your angle and centers the model to fit. Materials, visible parts, shadows, cuts, exploded view and backgrounds carry over. Transparent areas become black. Labels, measurements and selection highlights stay out of the clip.
  * Animation and auto-rotation pause while the dialog is open. Keep the window size fixed during rendering. You can cancel and retry without uploading a model or video.
* **Export GLB** in the viewer sidebar downloads a standalone `-edited.glb` file. It includes the assembled model with all parts, including hidden ones, and your color, roughness and metalness edits. Wireframe, selection highlights, cuts, exploded offsets, labels, measurements and viewer cameras stay out of the file. Save a project as well to keep your inspection settings.
  * For a GLB, the exporter edits the original material definitions and reuses the binary data, retaining embedded textures, animation clips and the original scene hierarchy. Source metadata also remains in the file. Choose a self-contained GLB.
  * For OBJ, STL, PLY and FBX, set the source unit in the export dialog. GLB uses meters. If the source unit is unknown, the default of meters keeps the original numbers. The export includes the geometry and colors loaded by the viewer. OBJ material libraries and external textures are excluded.
  * Under **Optimization**, choose **Standard GLB** for the original export behavior, **Compact GLB** for lossless geometry compression, or **Simplify + compress** to reduce triangles on a copy. Choose **Optimize copy** to compare file sizes and triangle counts before downloading. File sizes compare against the standard GLB, with an estimate for large OBJ scans. Files using `EXT_meshopt_compression` require a compatible reader such as Bluaxoon. Already compressed GLBs retain their encoding. Textures stay unchanged.
  * The slider sets a target for the percentage of triangles to keep. The optimizer protects borders and limits geometric error. It skips small, rigged, morphing, quantized or unsupported primitives, so results vary. Use the original for measurements. Optimization runs locally, and you can cancel without changing the model in the viewer.
  * Large OBJ scans default to Compact when their uncompressed geometry exceeds the viewer’s 30 MiB GLB import limit. To bound memory use, scans above 64 MiB of geometry offer only Standard and Compact. The viewer warns about exports exceeding the import limit.
* **AR preview** under **Display** prepares a static view of the assembled model with all parts and material edits, entirely on your device. Choose a longest side of 20 or 50 cm, use GLB file scale in meters, or select the original file unit. Dimensions are approximate. Animation, cuts, annotations and selection effects stay in the viewer.
  * On a WebXR phone with surface tracking, open the site over HTTPS, load a model, choose **Start AR**, and grant camera access. Scan a table or floor and tap to place or move the model. Browsers with AR overlays also show rotation and exit buttons.
  * On a compatible iPhone or iPad, choose **Prepare AR → View in AR** for Quick Look. On desktop, choose **Prepare USDZ → Download USDZ** and transfer the file to the Apple device. A computer’s localhost link is local to that computer.
  * To limit memory use, USDZ generation accepts up to 300,000 triangles and 900,000 vertices. Textures are limited to 1024 pixels per side in USDZ. Complex finishes can look different in Quick Look. AR previews support up to 10,000 mesh instances.

### 2. 2D-to-3D Floor Plan Extractor (`/floor-upload`)
Upload a PNG or JPEG of one overhead plan (up to 15 MB, 24 megapixels). Use a straight scan with high contrast. The extractor aligns rotated drawings, measures horizontal and vertical wall bands, and checks for solid diagonal segments. The preview marks detected walls in blue.

The 3D view preserves the source aspect ratio and uses stroke widths for relative wall thickness. A clean gap stays open. Wall height is assumed, and units are relative. The extractor cannot infer real-world dimensions, classify doors and windows, or reliably distinguish all furniture and annotations. Crop out titles and other plans for best results. Check the overlay before relying on the layout.

### Edit a floor plan

After detection choose **Edit 2D**, or open **Try furnished plan** on the upload page. Toggle **Show blueprint** to trace the original image. The original detection thumbnail stays unchanged for comparison.

* Drag with **Draw wall** to add a segment. Select a wall and drag its line to move it or its endpoints to resize it. **Snap** aligns new endpoints with nearby walls and keeps shared corners together. Switch it off to detach a corner. Zoom with the wheel or buttons and pan by dragging empty space when zoomed in.
* With **Snap** on, dashed green guides line up endpoints horizontally or vertically. Drag near a parallel or perpendicular direction to highlight its reference wall. Parallel walls also snap to equal length when close. The live measurement uses pixels until you set a scale in **Measure**. Turn off **Snap** to draw freely.
* Select a wall in 2D, in 3D or from the wall list. **Add door** and **Add window** place each new opening in the largest free span. Width and position are percentages of the wall measured from its first endpoint. Each opening needs at least 5% of the wall, with 2% between neighbors. The plan supports up to 2,000 openings. Try Wall 6 in `/floor-view?sample=multiple`.
* Drag an opening along the wall in 2D, click its frame in 3D or choose it from the opening list. Use the trash button beside that list to remove only that opening. **Door** and **Window** switch the selected opening's type. **Inspect in 3D** shows its frame and hardware. Door swings and sliding panes update in both views. Check swing clearances yourself as doors can pass through furniture or walls.
* **Floors** lets you add a blank floor, duplicate the current one or **Add floor from blueprint** at the top of a building. Up to six floors share the first plan's drawing dimensions and calibration. Each can have its own walls, furniture, finishes, lighting and traced areas. Removing an upper floor also removes its connecting stairs. **Undo** restores them.
* Upload one PNG or JPEG at a time. Orange shows detected walls and blue shows the nearest populated lower floor (or the first populated floor). **Fit walls** centers the detected footprint inside the reference bounds. **Fit page** fits the whole scan, useful for drawings on matching sheets. Both preserve the aspect ratio. Check scale, rotation and position before applying. A scan alone cannot determine real-world scale.
* **Upload for Floor** loads a blueprint onto the selected floor. Replacing walls clears openings, traced areas and room-specific finishes on that floor. Check the positions of remaining stairs, lights and furniture. Undo reverts the import in one step. **Show blueprint** in **Edit 2D** uses the active floor's image. Save files contain the aligned geometry without source images or file names.
* Select the lower floor, choose **Add stairs** and drag the stairs in **Edit 2D**. Adjust orientation, run, width, step count and finish in **Floors**. Each pair of adjacent floors supports one straight flight. Check clearances on both levels. Rise follows the tallest wall on the lower floor. This is a design preview. Verify dimensions and building code requirements separately.
* **Kitchen** lets you place a straight, L-shaped, U-shaped or island layout in one tap. Try `/floor-view?sample=kitchen-empty` or open **Try kitchen** for a furnished example. Resize or rotate the preview before placing it. Undo removes the entire new layout in one step. Each unit can then be edited individually.
* Open **Furniture** and choose **Bedroom** or **Living room**. Place individual pieces or start with **Queen suite**, **Twin beds**, **Movie night** or **Corner sofa**. Undo removes a newly placed set in one step. Move, rotate or recolor its pieces independently. Rugs can sit under furniture and stay walkable.
* Select a new piece in a closed room to apply **Coast**, **Clay** or **Dusk** to the bedroom and living room collections in that room. **Save plan** includes these finishes. Select a bedside table or floor lamp and choose **Turn on lamp** to link a light. Try the editor at `/floor-view?sample=interiors` or walk through `/floor-view?sample=bedroom` and `/floor-view?sample=living`.
* Choose **Furniture → Decor** on any floor. Tap beside a window on the room side for fitted curtains, then adjust **Curtain opening**. Tap beside a clear wall for framed art or a round mirror. Adjust **Hanging height**, size and colors, or drag to another wall. Mirrors use a decorative highlight. Plants and vases can be placed and rotated on the floor.
* Wall decorations follow their supporting wall. Removing that wall or window, replacing the blueprint or leaving too little space for a decoration removes the affected pieces. **Undo** restores them. Try `/floor-view?sample=decor`, `/floor-view?sample=decor-living` or `/floor-view?sample=decor-bedroom`.
* Open **Bathroom** on any floor. Choose **Half bath**, **Shower suite** or **Bath suite**, or place individual fixtures. Use **Snap** to align with straight walls and nearby units. The orange arrow points forward. Tap a fixture to rotate, resize, recolor, duplicate or inspect it. Check window heights, door swings and clearance manually.
* Choose chrome, brass or black hardware on the selected fixture. In a closed room, choose **Lagoon**, **Pearl** or **Slate** to coordinate the floor, fixtures and hardware in that room. Undo reverts the whole style change. **Save plan** includes the fixtures and finishes. Try the furnished house at `/floor-view?sample=bathroom`, start inside at `/floor-view?sample=bathroom-walk`, or furnish the lower-right room at `/floor-view?sample=bathroom-empty`.
* **Save kitchen preset** downloads all kitchen units on the current floor, including appliances, colors, finishes and spacing. Other furniture, walls and blueprint images stay out of the preset. In your house, choose the destination floor and use **Kitchen → Import kitchen**. Pick the preset or an existing Bluaxoon floor plan JSON file. If several source floors have kitchens, choose one. Files are read locally.
* Check the preview, resize or rotate if needed, then tap a clear spot on the 2D plan. If both drawings are calibrated, the editor preserves measured sizes within the supported size range. Otherwise it estimates the size. **Cancel** leaves the house unchanged. **Undo** removes a placed import in one step. Use **Save plan** to keep the combined house. Try transferring the kitchen from `/floor-view?sample=kitchen` to the lower-right room in `/floor-view?sample=kitchen-house`.
* In **Edit 2D**, orange arrows show the front of each unit. **Snap** lines up units with horizontal and vertical walls or other units. Red previews indicate blocked placement. Check windows and door swings manually. After resizing or rotating an existing unit, move it if an overlap warning appears.
* Select a base cabinet or drawers to add a wall cabinet or microwave. Select the stove to add a hood. **Unit width** changes width independently. **Size** scales the entire unit, including the upper section. Choose a worktop and cabinet color, then use **Match cabinets on this floor** to copy those finishes across the floor. Check measurements in **Measure** before relying on the layout.
* **Rooms** labels closed spaces in **Edit 2D** and **3D view**. Kitchen units, beds, sofas, desks and dining tables suggest names. Select a tag or pick a room from the list, type a name and press **Apply**. Custom names are saved per floor. Use **Show labels** to hide the tags and the current room name on the **Walk** map. Try `/floor-view?sample=rooms`.
* Room dimensions show the horizontal and vertical spans of the wall centerlines. The area follows the room outline and excludes interior holes. Set the scale in **Measure** to switch from pixels to metres or feet. A numbered tag means there is limited space. Zoom in for details. After changing walls, check that the saved points are still inside the intended rooms. Replacing a blueprint clears the names on that floor.
* **Building** shows the complete stack in daylight. Set **Separate floors** to zero to line up the stairs with the openings. Try `/floor-view?sample=building`.
* **Tour** visits rooms in floor order, starting with the largest room on each floor. Each stop takes six seconds at normal speed. The camera pans within clear floor space and fades between rooms, including across floors. Rooms without a clear viewpoint are skipped. Open plans get an overview. With reduced motion enabled the camera stays still at each stop.
* Pause, change speed, select a room or use the left and right arrow keys to skip stops. **Walk here** gives you control at the current viewpoint. **Exit tour** or **Esc** returns to the editor. Try `/floor-view?sample=tour`.
* In **Walk**, choose **Record** to film your route, including stair climbs. Pause and resume to skip parts of your walk. Choose **Stop** to preview and download the clip. Try `/floor-view?sample=record`.
* **Record tour** starts at the first room, follows the tour speed and pauses, and finishes at the last room. Exiting the walkthrough or hiding the tab also ends a recording. Clips stop after three minutes of recording or about 64 MB, whichever comes first.
* Recording runs locally in the browser. Only the 3D scene is captured, without controls, audio or microphone access. Videos are up to 1280 pixels on the long edge and download as MP4 or WebM depending on browser support. Download before closing the page.
* In **Walk**, look through the stairwell to see the adjoining room. Approach a landing and press **E** or tap the floor prompt to walk up or down. The camera turns toward the stairs and follows the steps to the next landing. **Esc** exits the walk. Reduced motion skips the animation. Use the floor picker for instant travel, including disconnected floors. Try `/floor-view?sample=stairs`.
* **Roof** opens an exterior preview with one roof over the top floor and ceilings at each level's tallest wall. Switch between flat, gable and hip roofs, set the pitch or rotate the gable ridge. Choose **None** to see the ceilings. **Walk** shows the ceiling from inside and keeps stairwells open. **3D view** and **Edit 2D** keep the interior accessible. Try `/floor-view?sample=roof`.
* **Exterior** opens the complete building on a plot. Choose a wall finish and ground cover. The finish applies to the building preview without replacing interior materials. On scans with gaps, exterior wall sides are estimated. Use **Original** to return to the wall finishes you set earlier.
* Choose a garden item and tap visible ground. **Top view** makes placement behind the building easier. Select an item in 3D or in the list to move, resize, rotate or delete it. Use **R** to rotate and **Esc** to cancel. Objects can overlap for arrangements like a bench on a patio. Check placements again after changing the ground-floor layout. Up to 100 items share one plot. Save and reopen landscaping with version 9 JSON. Try `/floor-view?sample=exterior`.
* Roofs and ceilings follow closed rooms. If a drawing has at least three walls but no closed rooms, the preview estimates a rectangle from the wall extents. If some rooms are closed, only those rooms are covered. Close wall gaps in **Edit 2D** to refine the outline. The roof is a design preview, and its pitch and finishes are editable estimates. Custom settings save with the building in version 8 JSON.
* Multi-floor plans save in version 7 of the floor plan format. Single floors keep their existing formats, including version 5 for multiple openings and version 6 for lighting. Older projects still open.
* **Lights** opens a 3D preview with **Day**, **Dusk** and **Night** presets. Adjust the sun or moon direction, or use **Light rooms** to add ceiling lights to detected rooms without one, largest first. Try `/floor-view?sample=lighting` for a furnished night scene. The preview uses estimated wall heights and simulated lighting.
* Choose **Ceiling**, **Chandelier**, **Wall light** or **LED strip**, then **Add light**. Tap or drag and release in the top view. Tap near the desired wall face to snap a sconce or strip away from doors and windows. A red marker indicates a blocked spot. Choose **Done** or press **Esc** to return to 3D.
* Under **Lights**, link an existing furniture lamp or choose a fixture from the list or 3D view. Adjust brightness, color temperature and power. **Move** repositions a fixture. Move a linked lamp in **Furniture**. Deleting its table or lamp removes its light. Removing the light keeps the furniture. Wall fixtures follow their walls and are removed if the wall is deleted or the blueprint is replaced.
* Each floor has six slots shared by all fixture types, including switched-off lights. A chandelier uses one simulated beam, as does a strip. In **Walk**, use the time button to cycle presets and the bulb to toggle all lights without changing individual settings. Try `/floor-view?sample=evening`, `/floor-view?sample=evening-walk` or `/floor-view?sample=evening-bedroom`. Save the plan to keep the lights.
* **Walk** opens a first-person view. Try `/floor-view?sample=walk` to start facing the study door. Use **WASD** or hold the on-screen arrows to move. Drag to look around or use **←** and **→** to turn. Press **E** or tap the nearby door prompt. Tap clear space on the map to jump between rooms. **Esc** or **Exit walk** returns to the aerial view and restores the original door positions.
* Walking uses the wall layout, window sills, door panels and rectangular furniture footprints for collision checks. Calibrated plans use a 1.6 m eye level capped at 64% of typical wall height. Uncalibrated plans estimate eye level from wall height. Verify real clearances separately.
* On desktop, the small interactive 3D preview updates during edits. Choose **3D view** for the full model on any screen. Use **Delete**, **Undo**, **Redo** or **Reset layout** to correct edits. Undo and redo support Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z.
* **Furniture** offers eight built-in pieces. Choose a piece and tap the 2D plan to place it. Drag to move, press **R** to rotate by 90°, or use the size, angle and color controls. **Duplicate** lets you place another copy with the same settings. Select pieces in either view or from the placed items list. The size is relative to the drawing. The limit is 150 pieces per plan.
* Select a piece and choose **Inspect in 3D** to see it up close. Drag to orbit, scroll to zoom and choose **Back to plan** to restore the previous view. The browser generates the shapes, wood grain and fabric locally. Repeated pieces share geometry and textures, and saved layouts only store placement and finish settings for each piece.
* **Measure** lets you select a wall and enter its known endpoint-to-endpoint length in meters or decimal feet. Include any door or window in that span. Try **4.5 m** for Wall 1 of the furnished sample. The plan uses a single uniform scale, so perspective distortion and inaccurate wall detection affect results. Check a second known length before relying on the estimates.
* **Wall lengths** and **Room areas** toggle the labels on the drawing. Zoom or select a wall to read crowded labels. Automatic areas follow closed wall centerlines, including across modeled doors and windows. The sample should total **42.40 m²**. For open outlines or measurements along inside edges, use **Trace area**, tap corners around a room, then **Finish area**. Use **Undo** to remove the last point or turn **Snap** off to trace freely. Up to 50 traces of 100 corners each are saved separately. They stay fixed if walls move and never add to the automatic total.
* Once calibrated, select furniture and enter a width, depth or height to resize all three dimensions proportionally within the 25–200% size range. Changing the calibration updates measurements without moving objects.
* **Materials** opens the 3D view. Click a wall or room floor, or pick it from **Surface**. Choose a finish, tint it and change the pattern size and direction. Preview flooring patterns in 2D or 3D and check floor gloss in 3D. Try parquet, checkered marble and floral tile at `/floor-view?sample=textures`.
* Select a wall face in 3D, or choose a wall and pick **Side A** or **Side B**. The orange line in **Edit 2D** marks the selected side. The panel previews the pattern around doors and windows. Editing **Both** replaces any individual finishes on that wall. Resetting one side restores its base finish. Try **Art Deco**, **Stripes** and **Oak slats** at `/floor-view?sample=wallpapers`.
* Use **Choose wallpaper image** for walls or **Choose texture image** for floors. Pick a PNG, JPEG or WebP up to 8 MiB. For best results use a seamless image. Preview it, then select **Use texture**. The browser converts it locally to a repeating 128 × 128 tile and preserves its proportions when placing it. Reuse an image across walls and floors by clicking its thumbnail. Each level can use eight distinct images in total.
* **Wall default** and **Floor default** preserve individual finishes. **Reset** removes the current override. **Apply to all walls** and **Apply to full floor** replace all overrides of that type. Undo and redo include these changes.
* A room finish uses a point inside its closed outline. If walls move or rooms merge, check which room contains that point. Open outlines can hide a finish until they close again. The floor covers the full drawing on open or complex plans. Closed layouts of up to 100 rooms clip the floor to the interiors. Up to 100 custom room finishes can be stored.
* **Save plan** downloads a local JSON file containing dimensions, scale, units, traced areas, walls, openings, furniture, finishes and lighting. Each imported texture in use adds about 64 KiB per floor. The plan includes the small tile, without the original file, filename or metadata. The source blueprint, generated texture pixels and undo history stay out of the file. Use **Open saved plan** on the upload page to resume without sending it to the server. Earlier plans still open. Save before leaving or refreshing the editor.

---

## 🏗️ Architecture & Data Flow

```
┌────────────────────────┐
│   React Frontend       │◄── 3. Visualizes Extruded 3D Scene
│   (Vite + Three.js)    │─── 1. POST /upload-floorplan (Image) ──┐
└────────────────────────┘                                        │
            ▲                                                     │
            │ 4. Returns walls and inline PNG preview            ▼
┌────────────────────────┐                               ┌────────────────────────┐
│     Node/Express       │◄── 3. Returns Walls Coordinates│    Python Engine       │
│     (Upload Server)    │─── 2. child_process (execFile)─│   (OpenCV + NumPy)     │
└────────────────────────┘                               └────────────────────────┘
```

---

## 🛠️ Tech Stack & Dependencies

### Frontend (`/`)
* **Core Framework**: React 19, Vite, React Router DOM v7
* **3D Graphics Engine**: Three.js, `@react-three/fiber` (R3F), `@react-three/drei`, `three-stdlib`
* The interface uses Lucide icons and locally bundled Manrope and Space Grotesk fonts.
* **Linting**: ESLint, Globals

### Backend (`/backend`)
* **Server Framework**: Node.js, Express v5
* **File Handling**: Multer (Multipart uploads)
* **Network**: CORS
* **Automation**: Python integration via asynchronous subprocess execution (`child_process.execFile`)

### Computer Vision Pipeline (`/backend/processing`)
* **Language**: Python 3
* **Image Processing**: OpenCV (`opencv-python-headless`)
* **Vector Mathematics**: NumPy

---

## Run locally

Use Node.js 22.13+ or 24, npm, Python 3.11+ and pip. From the repository root, activate a Python virtual environment and install the dependencies.

```sh
npm ci
npm ci --prefix backend
python -m pip install -r backend/requirements.txt
```

For development, start `npm run dev:api` in one terminal and `npm run dev` in a second. Open the Vite URL. Vite forwards `/upload-floorplan` and `/health` to the local API on port 5000 by default. Both root commands read an optional `.env` based on `.env.example`.

For a production-style test, stop the development API, then run

```sh
npm run build
npm start
```

Visit [the status endpoint](http://127.0.0.1:5000/health) and [the floor plan page](http://127.0.0.1:5000/floor-upload). Try `blueprints/floor.jpg`. It should produce an overlay and 15 wall segments. The server checks the Python extractor at startup and exits with a setup error if it cannot load.

## Deploy as one web service

Use a host that supports long-running Linux containers. Set the build context to the repository root and use the included `Dockerfile`. It builds the frontend, installs Express and the Python dependencies, and serves both the site and the API from one port. Use the default container command, route traffic to the assigned `PORT` (default 5000), enable HTTPS and configure `GET /health` as the readiness check. No persistent upload storage is required.

To try the image locally with a different port, run

```sh
docker build -t viewer-app .
docker run --rm -e PORT=8080 -p 127.0.0.1:8080:8080 viewer-app
```

Visit `http://127.0.0.1:8080/floor-upload`. For deployment without Docker, install both sets of npm dependencies and the Python requirements as above, run `npm run build`, then use `npm start`. Keep the backend directory and the built `dist/` together. Configure the reverse proxy to preserve the public Host header, allow 15 MiB images plus multipart overhead and allow for the 45-second processing timeout. Avoid logging upload bodies.

| Setting | When to set it |
| --- | --- |
| `PORT` | The server reads the host-provided port at startup. Defaults to 5000. |
| `HOST` | Defaults to `0.0.0.0` for containers. Set `127.0.0.1` for local-only access. |
| `PYTHON` | Optional absolute path to the interpreter with NumPy and headless OpenCV installed. The container sets this automatically. |
| `VITE_BACKEND_URL` | Only for a separately built frontend. Set the public HTTPS API base URL before building it. Remove any old localhost override for single-service deployments. |
| `ALLOWED_ORIGINS` | Optional comma-separated list of exact external frontend origins, including scheme and port if nonstandard. By default browser uploads must come from the same host. |

### Separate frontend and backend

If using static frontend hosting, publish `dist/` with React route rewrites to `index.html`. Run `npm start --prefix backend` on a Python-capable Node host with the backend dependencies installed. Supply environment variables through that host. For example, build the frontend with `VITE_BACKEND_URL=https://api.example.com` and set `ALLOWED_ORIGINS=https://viewer.example.com` on the API. Rebuild after changing a Vite variable. Origin checks apply to browsers and do not authenticate API clients.

## Viewer checks

The 3D viewers require WebGL 2. When unavailable, the model page explains how to retry and the floor plan page draws the detected walls in 2D. If a running view loses its graphics context, use **Retry 3D** to reopen it without re-uploading the file. Refreshing the page clears the current upload.

Run `npm test` from the root for model loading, GLB export, project round trips, comparison, material isolation, annotations, selection, camera movement and animation playback.

## Floor plan checks

From the repository root after installing the backend and Python dependencies, run

```bash
python -m unittest discover -s backend/processing
npm test --prefix backend
```

These tests exercise measured rooms, all sample blueprints, the upload-to-geometry path and file retention.

## Upload privacy

- All 3D models load in the browser. Floor plans go to the configured backend for processing. Use HTTPS outside local development.
- The server processes each drawing in memory and sends it to Python through stdin. The POST response contains normalized walls and a base64 PNG (`previewPng`) with `Cache-Control: private, no-store`. The app writes no upload or preview files and serves no preview URLs. Deploy the frontend and backend together when upgrading from `maskUrl`.
- The preview includes the drawing. The viewer keeps the result in React state while you use the floor plan pages. Refreshing or leaving those pages clears it. Avoid logging request and response bodies in hosting infrastructure.
- Older installations may have files in `backend/uploads/`. Review those files separately before deleting anything. Ignoring or untracking files does not remove historical Git copies. The standalone Python CLI still writes a local preview when given an explicit input path.

## 📁 Key File Structure

```
3D-VIEWER/
│
├── backend/                       # Node Express Backend
│   ├── processing/
│   │   └── floorplan_to_json.py  # Computer Vision OpenCV Segmenter
│   ├── server.js                  # Main upload server & API layer
│   └── package.json
│
├── src/                           # React Frontend
│   ├── components/
│   │   ├── FloorPlanViewer.jsx    # Custom vanilla Three.js floorplan renderer
│   │   ├── Viewer.jsx             # React Three Fiber 3D asset model inspector
│   │   ├── Demo.jsx               # Interactive sample and finish controls
│   │   ├── headphones.js          # Selectable sample model geometry
│   │   └── StudioLight.jsx        # Local reflection lighting
│   │
│   ├── pages/
│   │   ├── Home.jsx               # Landing page with model and floor plan entry points
│   │   ├── FloorPlanUpload.jsx    # Blueprint upload controls
│   │   ├── FloorView.jsx          # Live viewport split layout
│   │   └── ViewerPage.jsx         # Local model uploader wrapper
│   │
│   ├── App.jsx                    # Routing configuration
│   └── main.jsx
│
├── blueprints/                    # Sample blueprints for testing
├── public/models/                 # Sample GLB files for inspection
├── package.json                   # Frontend dependencies
└── vite.config.js                 # Dev server setup
```

---

## 📝 Troubleshooting & Optimization

* **Python Command Errors**: Set `PYTHON` to the Python executable where you installed the dependencies. The server uses `python` first on Windows and `python3` first on macOS and Linux.
* **OpenCV missing modules**: Install `backend/requirements.txt` in the Python environment used by the server. Use a fresh virtual environment to avoid conflicting OpenCV packages.
* **Large Blueprint Slowdown**: The Python script automatically scales down blueprints exceeding `1800px` on their longest side. This protects wall detection from latency while preserving accurate architectural proportions.
* **Mesh click alignment**: Make sure to click inside structural lines in the Canvas. When inspecting external models, ensure they contain standard polygon coordinate maps so vertex metrics calculate successfully.

---

## 📄 License
This project is open-source and available under the [MIT License](LICENSE).
