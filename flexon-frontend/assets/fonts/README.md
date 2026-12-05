# Web fonts (subsets)

The five web font files are subsets of the `@expo-google-fonts` TTFs (Big Shoulders Display 700 and 900, Instrument Sans 400, 600 and 700), in WOFF2, used on the web only (`src/theme/fontFiles.web.ts`). Native keeps the full TTFs from the packages (`src/theme/fontFiles.ts`).

Kept: Basic Latin, Latin-1, Latin Extended-A, general punctuation, the rupee sign, arrows, minus, check and cross marks; the `kern`, `liga`, `calt`, `tnum`, `lnum`, `pnum` and `case` features (tabular lining figures stay). A character outside the subset falls back to the system font for that character only.

Remake them after a font package update (fonttools with brotli, `pip install fonttools brotli`), from this folder's parent:

```
pyftsubset node_modules/@expo-google-fonts/instrument-sans/400Regular/InstrumentSans_400Regular.ttf --unicodes="U+0020-007E,U+00A0-017F,U+2000-206F,U+20B9,U+2190-21FF,U+2212,U+2713,U+2715,U+FEFF" --layout-features="kern,liga,calt,tnum,lnum,pnum,case" --flavor=woff2 --output-file=assets/fonts/InstrumentSans_400Regular.woff2
```

and the same for the other four files. Licence: SIL Open Font License 1.1, `OFL.txt`.
