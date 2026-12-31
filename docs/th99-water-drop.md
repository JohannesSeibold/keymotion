# Water drop and live effects for the EPOMAKER TH99 ISO-DE

This branch adds temporary reactive effects to **Lighting → Effects** and **Lighting → Live effects** on the wired German TH99. Keymotion's regular installer and Microsoft Store builds do not include this change.

## Try it

1. Close the other keyboard utilities, including any standalone preview. Connect the TH99 with a USB data cable and select USB on the keyboard.
2. Open **Lighting → Effects** and choose the first tile, **Water drop**. This opens a preview with the LEDs initially off for this effect. Press **G** or click a key in the drawing. The center starts in your chosen color and fades without a white flash. Try a key near the edge. The wave ends at the selected radius and never wraps.
3. Use **Spread speed** and **Glow time per key**. Try 8 keys/s and 180 ms at radius 3. Press a key again after an adjustment. A wide key counts from its center.
4. Turn on **Use Water drop** to see it on the hardware. The same effect and settings are also available under **Live effects**, where the switch is called **Test on keyboard**. If live lighting is locked, click **Open the guide**. At **Live lighting**, the guide suggests Music mode. You can stay on the Water drop tile to test the same live channel. Confirm only what worked.
5. Press **Esc**, select another effect tile, change tabs or switch windows to stop. Returning to Keymotion leaves the switch off. The effect runs in Keymotion and cannot be saved to the keyboard.

The effect runs only while this panel has focus. It uses physical key positions exposed by the window. An input device other than the TH99 can also trigger it in this window. Some system keys and Fn may be handled by the keyboard or Windows. Click the corresponding key in the drawing to preview those positions. No global keyboard hook is installed. Positions are used in memory while each wave is active. The preview does not save key assignments, macros or lighting profiles.

## Timing

The **Live effects** dropdown includes Water drop and local, key-triggered variations of all 19 lighting presets. You can also pick a preset under **Effects** and select **Adjust live speed and glow**. **Off** has no animation. These variations use Keymotion's temporary USB frames. The original presets and their save controls stay in **Effects**. Their firmware settings have no separate glow time.

- **Spread speed** sets the rate along the pattern, from 2 to 20 key spacings per second. At 8 keys/s, a drop reaches the next key after 125 ms and the third after 375 ms.
- **Glow time per key** sets how long each light lasts after the wave reaches it, including its fade, from 100 to 3000 ms. With the example above, a 180 ms glow ends at 555 ms on the third key. Short glows with slow motion can leave dark gaps.
- **Static**, **Single key on** and **Single key off** use **Fade-in speed** because they stay in place. Static lights a patch, Single key on lights the pressed key, and Single key off leaves the center of the patch dark. Colorful and Spectrum choose their own colors.
- Each variation keeps its controls separately while the Lighting page is open. The next press uses the new timing. Settings reset when leaving the page.

## Device and evidence

The cable reports the exact name `EPOMAKER TH99 Keyboard`, VID/PID `05AC:0250`, usage page `FF13`, usage `0001`. The receiver with the same VID/PID reports a different name. The existing `05AC:024F` and `0C45:8001` entries are separate variants.

The 103 positions combine the ISO layout with the measured LED assignments, including the four top-right keys. The raw vendor files are excluded. On 2026-12-31, a separate local test on firmware 1.02 sent 27 temporary frames in 1.36 seconds. The keyboard acknowledged `04 20`, the eight data packets were followed by `04 02`, and the saved effect returned. A second test confirmed localized waves at the center and edge in a standalone test window. These observations apply to the standalone test. The fork uses Keymotion's existing `lighting.preview` checks and its normal test guide.

## Development

Use the [upstream development instructions](../CONTRIBUTING.md) and this branch's locked dependencies. To check the device definition and effect locally, run

```sh
cargo test --locked -p kb-devices
node --test tools/water-drop.test.mjs
pnpm --dir app install --frozen-lockfile
pnpm --dir app build
```

The animation tests exercise all 103 centers at ten speeds and three radii. They check all 130 speed and glow combinations on neighboring keys, both controls on each live variation, simultaneous drops, cancellation, ISO-DE positions and the three-key limit.
