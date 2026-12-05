# Storefront and admin UI refresh

The refresh keeps existing routes, product data, APIs, translations, inquiry submission and admin authentication. The UI uses forest green, copper accents, white photography panels, rounded controls and a clearer admin workspace hierarchy. No runtime dependencies were added.

## Motion

- Pointer-following spotlight on product, information and metric cards (mouse/fine pointer only, requestAnimationFrame throttled).
- Hover lift on storefront cards and action buttons.
- IntersectionObserver-driven reveal with a short stagger for below-fold content. Content is visible without JavaScript; the hero headline is never delayed.
- Floating glass RFQ/compare/saved toolbar, with hover feedback on desktop.
- Drawer entrance using transform and opacity.
- Sliding admin navigation selection with native keyboard-operable buttons and aria-current.
- Count-up for real numeric admin metrics. Screen readers receive the final number, not intermediate values.
- System reduced-motion preference disables CSS animations, cancels active reveal/count animations and stops automatic hero slides. Manual slide selection stays available.

## Validation

Production build and TypeScript checks; existing security and admin MFA integration suites. Browser visual QA was unavailable: the managed preview launcher injected Vite-only --host/--strictPort options into this Next.js app. No production startup commands were changed to work around that preview limitation.

After deployment, review desktop/mobile homepage, product details, RFQ list, admin navigation and settings, and repeat with reduced motion enabled. Production data/images can differ from local defaults.
