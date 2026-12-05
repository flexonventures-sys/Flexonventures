# src/features

One folder per view (`play`, `organiser`, `ref`, `owner`, `home`, `builds`, `events`, `venues`, `catalogue`), one file per screen. Route files under `app/` stay thin: they import a screen from here and export it. Every screen is a placeholder for now (`placeholder/PlaceholderScreen`); replace a screen file to build that view. Screens take UI from `@/ui`, data from `@/api` and types from `@/contract`.

Dynamic routes (`[id]`, `[n]`) are exported as a shared shell that the server also uses for ids created after the build. Do not render anything that depends on route params in the first render pass: gate it on `useHydrated()` from `@/ui`, or let it arrive with the data query.
