# Water drop for the EPOMAKER TH99 ISO-DE

This branch adds a temporary reactive effect to **Lighting → Water drop** on the wired German TH99. Keymotion's regular installer and Microsoft Store builds do not include this change.

## Try it

1. Close the other keyboard utilities, including any standalone preview. Connect the TH99 with a USB data cable and select USB on the keyboard.
2. Open **Lighting → Water drop**. Press **G** or click a key in the drawing. Try a key near the edge. The wave ends at the selected radius and never wraps.
3. Choose a color, speed, brightness and a radius of one, two or three key spacings. The center of a wide key determines whether it lights up.
4. Enable **Test on keyboard** to see it on the hardware. If live lighting is locked, click **Open the guide**. At **Live lighting**, the guide suggests Music mode. You can stay on **Lighting → Water drop** to test the same live channel. Confirm only what worked.
5. Press **Esc**, change tabs or switch windows to stop. After switching windows the USB test stays off until you turn it on again.

The effect runs only while this panel has focus. It uses physical key positions exposed by the window. An input device other than the TH99 can also trigger it in this window. Some system keys and Fn may be handled by the keyboard or Windows. Click the corresponding key in the drawing to preview those positions. No global keyboard hook is installed. Positions are used in memory while each wave is active. The preview does not save key assignments, macros or lighting profiles.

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

The animation tests exercise all 103 centers at three speeds and three radii. They also cover simultaneous drops, cancellation, ISO-DE positions and the hard upper bound of three key spacings.
