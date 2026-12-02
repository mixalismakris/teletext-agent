# Requirements Document

## Introduction

Add keyboard-driven page navigation to the existing teletext renderer. Users type a three-digit page number (100–899); the system validates digits as they arrive, shows partial input in the header, displays a searching state, then reveals the target page row-by-row. All routing logic lives in a pure `router.js` module with no DOM access.

---

## Requirements

### 1. Input State Machine

#### 1.1 Digit acceptance

> WHEN the user presses a key
> IF the key is a digit character (0–9)
> THEN the input state machine processes that digit.

#### 1.2 Non-digit keys ignored

> WHEN the user presses a key
> IF the key is not a digit character
> THEN the state machine takes no action and state is unchanged.

#### 1.3 First-digit validation

> WHEN the state machine receives the first digit
> IF the digit is 1–8
> THEN it is accepted and the machine moves to the one-digit-entered state.

#### 1.4 First-digit rejection

> WHEN the state machine receives the first digit
> IF the digit is 0 or 9
> THEN the digit is rejected and the machine resets to idle.

#### 1.5 Second-digit acceptance

> WHEN the state machine is in the one-digit-entered state and receives a digit
> IF the digit is 0–9
> THEN it is accepted and the machine moves to the two-digit-entered state.

#### 1.6 Third-digit acceptance

> WHEN the state machine is in the two-digit-entered state and receives a digit
> IF the digit is 0–9
> THEN the three-digit sequence is accepted and the machine emits a page-request event carrying the page number as an integer, then resets to idle.

#### 1.7 State machine is pure

> The InputStateMachine class (or object) in `router.js` MUST NOT access `document`, `window`, or any browser global. It MUST be importable in a Node.js test environment without error.

---

### 2. Page Registry

#### 2.1 Registry structure

> The registry is a `Map` whose keys are page numbers (integers) and whose values are async functions with signature `() => pageData`.

#### 2.2 Page 100 registration

> Page 100 MUST be registered in the registry as an async function that returns the existing page-100 data object (migrated from `main.js`).

#### 2.3 Unknown page fallback

> WHEN `lookupPage(n)` is called with a page number not present in the registry
> THEN it returns a resolved Promise carrying the PAGE_NOT_FOUND page data object, with `pageNumber` set to the requested number.

#### 2.4 PAGE_NOT_FOUND content

> The PAGE_NOT_FOUND page data MUST be a full teletext page in the style of the off-air page: a title bar, the message "PAGE NOT FOUND", and the line "PRESS 100 FOR THE INDEX", every row at most 40 characters in the 8 colours.

#### 2.5 Registry and lookup are pure

> The registry Map and `lookupPage` function MUST live in `router.js` and MUST NOT access any browser globals.

---

### 3. Header Display During Input

#### 3.1 Partial input display

> WHEN the user has typed one or two digits
> THEN the header row shows the digits typed so far in place of the page number label, and the clock on the right is unaffected.

#### 3.2 Header reset on idle

> WHEN the state machine is in the idle state (no digits typed)
> THEN the header shows the current page number as normal.

---

### 4. Searching State

#### 4.1 Searching header

> WHEN the third valid digit is confirmed and the page data has not yet resolved
> THEN the header row shows "SEARCHING P<n>..." where <n> is the three-digit page number and "..." cycles through one, two, and three dots, advancing one dot per second.

#### 4.2 Searching header blocks clock tick

> WHILE the system is in the searching state
> THEN the clock tick MUST NOT overwrite the searching header.

#### 4.3 Searching ends on data ready

> WHEN the page data Promise resolves
> THEN the searching state ends and the reveal animation begins.

---

### 5. Reveal Animation

#### 5.1 Header reveals immediately

> WHEN the page data is ready
> THEN row 0 (the header) is updated immediately with the new page number.

#### 5.2 Content rows reveal sequentially

> WHEN the page data is ready
> THEN content rows 1–23 are painted top-to-bottom, one row every 40 ms, using `setInterval` or a `setTimeout` chain.

#### 5.3 Reveal completes before next navigation

> A new page request received during an in-progress reveal cancels the current reveal and starts the lookup for the new page immediately.

---

### 6. Initial Load

#### 6.1 Page 100 on load

> WHEN the DOM is ready
> THEN page 100 is painted immediately with no typing required, no searching state, and no reveal animation.

#### 6.2 Clock starts on load

> The `setInterval` clock MUST start running on load and MUST continue running at all times, including during searching and reveal states.

---

### 7. Module Boundaries

#### 7.1 router.js is pure

> `router.js` MUST export: `InputStateMachine`, `registry` (Map), `lookupPage`, `PAGE_NOT_FOUND`, and the page-100 data object. It MUST NOT import or reference `document`, `window`, or any browser-only API.

#### 7.2 main.js owns the DOM

> `main.js` MUST import from `router.js`, wire `keydown` event listeners, call `lookupPage`, drive the reveal animation via `setInterval`/`setTimeout`, and manage the header override during searching and typing states.

#### 7.3 renderer.js is not modified

> `renderer.js` MUST NOT be changed. All existing exports (`validateColour`, `expandRow`, `expandPage`, `buildHeader`) continue to be used as-is.

---

### 8. Out of Scope

The following are explicitly excluded from this feature:

- AI agent integration or network calls to external services
- Additional pages beyond page 100
- Styling changes to `style.css`
- Mouse or touch input
- Mobile keyboard input handling
