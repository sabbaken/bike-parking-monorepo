# AGENTS.md

## Development and verification

We are building an MVP. The priority is to implement a feature quickly and hand it over for review. Some features may not stay in the product, so don't spend time on polish.

- The user does manual QA in an emulator or on a real device. Don't check the UI yourself: don't launch simulators or emulators, click through screens, take screenshots, or write one-off scripts and mock servers for this purpose unless explicitly asked.
- After making changes, run `pnpm typecheck` and `pnpm lint`.
- If the UI needs an automated check, write a repeatable e2e test in the repository instead of checking by hand. Do this only for established key scenarios or at the user's request, not for every new feature.
- Do exactly what was asked. Don't add polish, rare states or refactoring on your own; suggest them in one line in the report instead.
- Be careful with authentication, access rights, data deletion and database migrations: reread the code and call out the risks separately.
- At the end, briefly state what was done and what to check by hand (3–5 items). Don't claim that the UI works if it hasn't been checked.
- Fix bugs based on the user's feedback.
- Pass these rules on to subagents in their tasks.
- Use the iOS simulators shared by all projects: `iPhone 18 Pro` for development and screenshots, `iPad Pro 13-inch (M5)` and `iPhone Duo` for screenshots only. Don't create, clone or rename simulators: disk space is limited.

## Interface style

- On iOS, use current system components in the Liquid Glass style (iOS 26+). Don't build custom headers, "Cancel" / "Done" text buttons or other elements in the style of older iOS versions.
- Screens and modals with header actions: on iOS, use the system header with round buttons via `ScreenHeader` (`apps/mobile/src/features/submissions/screen-header.tsx`) and `...nativeHeader` in `src/app/_layout.tsx`. The cross closes the screen, the accent button with an icon confirms.
- Make a modal an expo-router route rather than using `Modal` from React Native, which has no system header.
- For standalone floating buttons on iOS, use `GlassView` from `expo-glass-effect` with a fallback background for versions without Liquid Glass.
- Confirm destructive actions with `useDestructiveAlert()` (`apps/mobile/src/features/destructive-alert.tsx`), not `Alert.alert`: on Android it shows a Material 3 dialog with a red button. Render its `dialog` on the screen.
- Every screen must work in both light and dark themes. Take colors from `usePalette()`.
