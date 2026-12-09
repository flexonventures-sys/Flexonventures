# Web fonts (subsets)

The web font files are WOFF2 subsets, used on the web only (`src/theme/fontFiles.web.ts`); native keeps the full TTFs (`src/theme/fontFiles.ts`). Each style has its own set, and only the active style's fonts load (`activeStyle` in `src/theme/tokens.ts`).

- **FlexOn Ventures** (active): Saira Expanded 800 and 900 (display), Saira 800 (scores and big figures), Oxanium 400, 600 and 700 (text). The full TTFs are in `ttf/`.
- **Original+**: Big Shoulders Display 700 and 900, Instrument Sans 400, 600 and 700, from the `@expo-google-fonts` packages.

Kept: Basic Latin, Latin-1, Latin Extended-A, general punctuation, the rupee sign, arrows, minus, check and cross marks; the `kern`, `liga`, `calt`, `tnum`, `lnum`, `pnum` and `case` features (tabular lining figures stay). A character outside the subset falls back to the system font for that character only (`fontFallbacks` in tokens: Oxanium has no rupee sign, so the strong text weights fall back to a face that has one).

Remake them after a font update (fonttools with brotli, `pip install fonttools brotli`), from this folder's parent:

```
python -m fontTools.subset assets/fonts/ttf/Oxanium_400Regular.ttf --unicodes="U+0020-007E,U+00A0-017F,U+2000-206F,U+20B9,U+2190-21FF,U+2212,U+2713,U+2715,U+FEFF" --layout-features="kern,liga,calt,tnum,lnum,pnum,case" --flavor=woff2 --output-file=assets/fonts/Oxanium_400Regular.woff2
```

and the same for the other files (the Original+ ones from `node_modules/@expo-google-fonts/...`). Licence: every face is under the SIL Open Font License 1.1, `OFL.txt`.
