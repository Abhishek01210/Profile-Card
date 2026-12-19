# Abhishek Singh

A personal profile card for the AveFold Software Engineer practical assignment. Abhishek Singh is an AI Automation Engineer building AI agents and intelligent automation workflows. Visitors can explore seven skills, play his name on the keyboard and save a contact card.

## Open the page

Extract the ZIP and open `index.html` in a current browser. Keep the files and the `assets` directory together. The page needs no build, installed packages, API keys or network connection.

For a local HTTP preview, open a terminal in the folder containing `index.html` and run the following command if Python 3 is installed.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Visit [the local page](http://127.0.0.1:8000/). Press Ctrl+C in the terminal to stop the server. HTTP is preferable when checking persistence because browsers can apply different storage policies to local files.

## Try the card

- **Skip intro** reveals the finished card immediately. A click, tap, scroll or keypress works anywhere during the sequence. Press Tab to go straight to the theme switch. The entrance runs once per page load, including a reload. It never replays when switching themes or exploring skills.
- **Theme** follows the operating system on the first visit and responds to changes until the visitor makes a choice. The sun and moon switch stores the choice under `as-profile-theme` in local storage. Clearing that entry restores automatic detection. If the browser blocks storage, the switch still works for the current page.
- **Download contact** saves a vCard 3.0 file with structured and formatted names, the professional title and all seven skills in a folded note. This is a regular download link that works with JavaScript disabled. Mobile browsers may offer a contact preview. No email address or phone number was supplied. To add verified details later, insert `EMAIL;TYPE=INTERNET` and `TEL;TYPE=CELL` fields before `END:VCARD`, keeping CRLF line endings. Update the corresponding file checks in `tests/check.cjs`.
- **Keyboard** responds to a pointer or a touch. Tab to the illustration and type letters, digits, Space or Enter. The keyboard listens only while focused and does not record or transmit input.
- **Play my name** presses the keys for Abhishek Singh in order and ends on Enter. Press again or use Escape on the playback control to stop. Reduced motion skips the sequence, shows the full name immediately and removes spring interpolation.
- **Without JavaScript** the profile, skill list, system colors, download and a static rendering of the keyboard remain available.

## Skill simulations

Hover over a skill or focus it with Tab to highlight its initial on the keyboard. Select a skill with a click, tap, Enter or Space. A short keyboard cue plays and the name control gives way to a labeled simulation. The example’s action switches between two scenarios. Select another skill to switch examples. Escape, the close control or selecting the same skill again restores the name control.

Each example uses scripted local data. These simulations make no requests, run no Python or AI models and change no external data. The sample store policy and invoice are illustrative.

| Skill | What to try |
| --- | --- |
| Python | Reverse the sort order of a list and compare the results. |
| FastAPI | Send a text ID to a route that expects an integer, then restore the valid ID. |
| API Integration | Add a token to a rejected ticket request and retry it. |
| RAG | Retrieve a passage from a sample store guide to answer a question about a return window. |
| Prompt Engineering | Change a city extraction request to require a JSON object. |
| Workflow Automation | Approve an invoice to trigger a ledger update and a notification. |
| LLMs | Add morning context to change a next-token prediction. |

## Design and implementation

The card uses the paper and graphite palettes of Hallmark’s Console direction. An angular AS monogram leads into the name. The warm keycaps repeat the initials on the keyboard. An orange cable leads off the card, while the guide lines, hatching and dot pattern stay on the illustration side. The download has the strongest contrast so it stays distinct from the optional interaction.

Below 760 CSS pixels, the two columns become a single stack. Container queries arrange the seven icons and labels in two or three rows, with dividers between adjacent skills. Only the icon and label scale on hover or keyboard focus. The orange text and underline share one 310 ms sweep, so they stay aligned when the pointer leaves. Touch uses the open example to show the active skill. Reduced motion removes scaling and applies the color immediately.

### From drawing to working keyboard

The silent 2.94-second entrance follows one clock. The stages overlap so the drawing becomes the same keyboard visitors can play.

| Time | What happens |
| --- | --- |
| 0–1.00 s | An orange cursor tracks each character as three commands type out, with brief pauses between lines. The completed lines stay visible until the terminal fades. |
| 0.45–2.06 s | A drafting grid and dimension lines appear as SVG strokes trace the base, cable and 60 keycaps. |
| 1.28–2.04 s | The base rises, the cable moves into place and individual keys settle from left to right. Color returns along the cable. |
| 1.78–2.94 s | An orange pulse travels toward the connector. Keys light up in order of distance from it as the keyboard moves into place and the profile appears. |

The final layout is reserved before the first paint. The Web Animations API moves the existing Hairline groups using transforms and fades. Temporary paths use the keyboard’s own contours and normalized stroke lengths. On phones, the drawing stays centered a little longer so the cable pulse remains visible. The visual review also led to opaque key faces that hide overlapping construction lines on small screens.

Completion and interruption both remove the temporary outlines, animations and event listeners. Resizing the window, leaving the tab or enabling reduced motion finishes the sequence immediately. Visitors with reduced motion enabled or without Web Animations support see the finished card directly. The terminal is decorative and hidden from screen readers.

### Theme changes

On a manual theme change, the browser captures the old and new page with the View Transition API. The new view is clipped to an expanding path centered on the measured switch. Seventeen keyframes combine several waves with different speeds. Cubic curves smooth the edges, and the last frame extends past the farthest viewport corner. The same 900 ms animation runs in either direction.

A transition lock ignores extra activations until the first change finishes. Resizing the window or enabling reduced motion skips the remaining animation. If view transitions or animated path support are unavailable, the theme switches directly. Reduced motion also disables the entrance and automated skill keystrokes. The results stay available.


Semantic HTML, CSS Grid, custom properties, `light-dark()` and plain JavaScript keep the implementation small. The switch has an accessible name and checked state. A keyboard focus outline stays within the illustration, and the controls have at least 44 CSS pixels of height. The page uses no trackers, external requests or audio.

### Files and dependencies

| File | Purpose |
| --- | --- |
| `index.html` | Profile, controls, monogram, cable and first-paint theme selection |
| `tokens.css` and `profile.css` | Color, typography, responsive layout and interaction states |
| `profile.js` | Ink mask, theme persistence, skill examples, focused keyboard input and playback |
| `entrance.js` | Shared animation timeline, Hairline contour tracing, assembly, activation wave and skip handling |
| `abhishek-singh.vcf` | Downloadable contact |
| `assets/hairline.js` | Locally bundled keyboard export from [Hairline](https://github.com/lucasmarkes/hairline) 0.5.1 by Lucas Marques, MIT |
| `assets/keyboard.svg` | Snapshot of the keyboard for browsers with scripting disabled |
| `assets/host-grotesk.woff2` | [Host Grotesk](https://github.com/Element-Type/HostGrotesk) Latin variable font from Fontsource 5.3.1, SIL Open Font License 1.1 |
| `assets/mark.svg` | AS favicon |
| `tests/` | Optional local checks, excluded from the page runtime |

Both third-party licenses are in `assets/`. Hairline supplies the isometric geometry, pointer detection, key movement and reduced-motion behavior. The local controller adds colored tops, legends and a playback sequence using the projected key positions. It follows the SVG group order and path format of the pinned version. Rerun the tests and inspect wide keys before upgrading Hairline. The bundle was created with esbuild 0.28.2 from an entry exporting only `keyboard` with the IIFE global `Hairline`.

## Verification

Tests ran on Windows with Node.js 22.14.0, Chrome 158 and Microsoft Edge 159. A separate Firefox 161 smoke test verified the entrance, 900 ms mask, theme persistence and Python and RAG examples at desktop and mobile sizes. The local suite uses Playwright Core 1.66.1 and axe-core 4.14.1. These are optional development dependencies.

| Check | Result |
| --- | --- |
| Responsive layout in both themes | Passed at 16 widths from 320 to 1920 CSS pixels per browser, including both sides of the 760 and 900 pixel breakpoints |
| Liquid transition | Passed 900 ms timing, switch-center origin, uneven intermediate radius, corner coverage, both directions, rapid reactivation and direct fallback |
| Skill simulations | Passed all seven examples and their alternate results, hover and keyboard previews, touch activation, switching, close and focus return |
| Entrance | Passed character steps, cursor position, line pauses, SVG stroke progress, staggered assembly, pulse direction, activation wave, full reveal, stable card height and 2,940 ms timeline |
| Motion and interruption | Passed natural completion, skip controls, cleanup, reduced motion and theme changes without replay |
| Theme and storage | Passed live system changes, manual override, reload persistence and blocked storage |
| Input | Passed Tab order, keyboard activation, pointer, simulated touch, playback order, interruption and reduced motion |
| Contact download | Passed filename, byte comparison, vCard fields, escaping and line endings over HTTP |
| JavaScript disabled | Passed static keyboard loading and download visibility |
| Accessibility | No violations reported by the selected axe rules at 390, 768 and 1440 pixels in both modes with the simulation closed and open, for 12 scans per browser |
| Browser diagnostics | No page exceptions or console warnings or errors during the HTTP suite |

A separate headless Chrome check recorded zero cumulative layout shift at 1280 × 800 and at 375 × 667 with 4× CPU throttling. Frame delivery varied during startup, especially under throttling. After the first 600 ms of the throttled run, no frame interval exceeded 40 ms. No entrance animations remained after the reveal.

These checks use desktop browsers with simulated viewport sizes and touch input. Physical phones, Safari, screen readers and import into a native contacts app were outside the test run. Automated checks alone do not establish WCAG conformance.

### Repeat the checks

With Node.js 20 or newer and Chrome or Edge installed, run these commands from the extracted project directory. The first command downloads only the testing dependencies. Run the command for the installed browser.

```sh
npm ci --prefix tests
npm test --prefix tests
npm test --prefix tests -- msedge
```

The suite starts a temporary HTTP server on the loopback interface, opens an isolated headless browser and closes both when complete. To deploy, copy the HTML, stylesheets, both JavaScript files, vCard and assets folder to a static host.
