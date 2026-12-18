# Camera (2026-12-18, J's UAT)

## Audit
- Look stick (left) is a rate control. Stick right: theta falls, view turns right (checked against the move basis, right = (-fz, fx)). Not inverted.
- Stick or arrow up: pitch falls, camera drops, view looks up. Standard non-inverted; kept as the default.
- Move stick is relative to camera yaw. Correct.
- Old response: linear, no deadzone, no acceleration, fixed 1.2 rad/s yaw and 0.7 rad/s pitch times real dt (frame-rate independent; dt capped 0.05 s). Input is in CSS pixels, so no devicePixelRatio issue.
- Finding: no inversion bug; the unnatural feel was a slow fixed rate, no fine control, no drag, no zoom.

## Decisions
- One `CAMERA_CFG` in `src/index.html` (between `CAMERA CFG BEGIN/END`) drives defaults, ranges, presets, stick, drag, gesture and button spots. Settings live per device under `tomb_run_camera_v1`, validated on load.
- Stick response now has a deadzone 0.08 and power-1.5 curve, and default sensitivity 1.5: slower than before below about 53% push, faster above; arrow keys now 1.8 rad/s. Defaults keep the old camera position and lens.
- Drag on the picture turns the view (right = right, up = look up); a still short touch throws the boomerang on release. Pinch needs both fingers down within 150 ms; wheel zooms on desktop.
- Camera update is two steps (`cameraDesired`, `cameraApply`) so a wall pull-in step can sit between them.
- depth_28 pins `theta -= cxIn * 1.2 * realDt;` and the `PHOTO_CFG.gameDist` render line, so `PHOTO_CFG.gameDist` follows the camera distance at runtime.

## Auto camera (2026-12-18, J's UAT)
- The on-screen look stick is gone. Drag-to-look, pinch, wheel, presets and the gear sliders stay. Arrow keys still look (same `CAMERA_CFG.stick` shaping, still the pinned `theta -= cxIn * 1.2 * realDt`).
- Auto camera is the default (`camSet.auto`, saved in the same key, missing = on). Each frame the view yaws toward the point `AUTO_CAM_CFG.lookAheadDist` further along the route from the hero's nearest route point, eased with time constant `tauS`.
- The route is the level's checkpoints then the ruby (the polyline makeEscape reverses), not room centre lines: those fold back at turns. In the escape's return half the camera uses the same route reversed (point for point makeEscape's path, ruby to entrance); ESCAPE.enabled is false today so that path does not run in the game yet.
- Inside a room the nearest route point is searched only on that room's legs (`roomSegs`, and `roomSegsBack` walked back); outside every room, the whole route. A whole-route search matched a hero beside a U-turn's earlier leg to that leg and turned the view up to 179 degrees. Known exception: a generator layout class where rooms that are not neighbours on the route overlap or open onto each other (about 0.4% of random seeds; level 6 seed 1 is the case in the tested set: room 2's lower corner opens onto room 3, so the shortest walk cuts from the hall into room 3 while the route goes to room 2's entry first). It is being fixed in a separate generator PR.
- `minAimDist` 1.5: a look-ahead point closer than that (circling the ruby) holds the view instead of spinning it. A respawn or hardcore restart snaps the view along the route; a camera finger silent for `heldStaleS` (10 s) counts as lifted.
- A swipe, arrow key, held finger or pinch overrides; auto returns after `idleReturnS` (2 s) of no input. Off in photo mode and in the camp (no route).
- Depth tests: depth_28_photo:40 and depth_31_camera:174 were updated because they pinned the stick's CSS selector and `input.cy`.
