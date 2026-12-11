# Cross-device UI/UX validation

## Responsive design layer
The final stylesheet, `mindmetric-responsive.css`, is loaded after the existing design system and feature styles. It is intentionally an additive override layer: existing pages, data flows and feature styles remain in place.

### Supported layout classes
- Compact phones (320–600 CSS px): single-column content, safe-area-aware fixed bottom navigation, stacked hero, full-width modal surfaces and touch-sized controls.
- Tablets and foldables (601–1024 CSS px): compact sidebar, adaptive two-column content, no desktop/mobile navigation collision.
- Laptops and desktops (1025–1599 CSS px): fluid sidebar/content split with capped reading width.
- Large monitors and TV browsers (1600+ CSS px): larger type, spacing, navigation and controls; content width remains bounded.
- Landscape short viewports: reduced vertical whitespace and responsive hero/gauge sizing.

### UX and accessibility
- Uses fluid `clamp()` sizing, flexible grids and overflow-safe media/content.
- Honors iOS/iPadOS safe-area insets and dynamic viewport height where supported.
- Coarse-pointer controls target at least 44 CSS px; form controls use 16px on touch devices to avoid iOS focus zoom.
- Keyboard focus rings, forced-colors support, reduced transparency and reduced-motion preferences are respected.
- Page entrance and card transitions are decorative only; no content or state depends on animation.
- Print styles hide app navigation and preserve readable report content.

## Validation matrix
Automated browser tests remain the source of regression protection. The following manual matrix is recommended before production sign-off because GitHub-hosted browser tests cannot reproduce every OEM TV browser or physical device:

| Target | Viewport test | Key checks |
|---|---:|---|
| iPhone SE class | 320×568 | no horizontal scroll, safe-area nav, modal fit |
| iPhone modern | 390×844 | bottom navigation, keyboard, portrait/landscape |
| Android phone | 360×800 | touch targets, forms, bottom nav |
| iPad portrait | 768×1024 | tablet sidebar/content, no nav overlap |
| iPad landscape | 1024×768 | compact sidebar, dashboard grids |
| MacBook/laptop | 1366×768 | desktop navigation and content width |
| Desktop monitor | 1920×1080 | readable max-width, scaled spacing |
| TV browser | 1920×1080 and 3840×2160 | distance readability, focus navigation, remote input |

A CSS breakpoint does not guarantee compatibility with every operating system or TV browser. Validate physical Safari, Chrome/Android WebView, macOS browsers and the target TV's browser before declaring universal support.
