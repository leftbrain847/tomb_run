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
