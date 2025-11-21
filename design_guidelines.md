# Design Guidelines: Poker Session Timer

## Design Approach
**System**: Material Design-inspired utility application
**Rationale**: Timer applications demand clarity, immediate recognition of state, and reliable interaction patterns. Material Design provides excellent visual feedback systems and component hierarchy suited for single-purpose utility tools.

**Design Principles**:
1. Glanceable information - timer must be instantly readable
2. Clear state differentiation - visual distinction between running/paused/stopped
3. Reliable touch targets - buttons sized for quick, error-free interaction
4. Minimal cognitive load - interface gets out of the way of the task

## Layout System

**Spacing Primitives**: Tailwind units of 2, 4, 8, 12, 16, 24
- Component padding: p-4, p-8
- Element gaps: gap-4, gap-8
- Vertical rhythm: space-y-8, space-y-12
- Button padding: px-8 py-4

**Container Structure**:
- Centered vertical layout: flex flex-col items-center justify-center min-h-screen
- Fixed content width: max-w-md mx-auto
- Mobile-first with comfortable padding: px-8

## Typography

**Font Stack**: System font stack for instant rendering
```
font-family: system-ui, -apple-system, sans-serif
```

**Hierarchy**:
- App title: text-2xl font-medium tracking-wide
- Timer display: text-8xl md:text-9xl font-bold tabular-nums tracking-wider (mono-spaced digits for stable width)
- Status text: text-base opacity-80
- Button text: text-base font-medium

## Component Library

### Timer Display
- Massive centered digits with tabular-nums for stable width during counting
- Letter-spacing for enhanced readability
- Clear visual weight to dominate viewport
- Format: HH:MM:SS with colon separators

### Button Group
- Horizontal layout with consistent gap-4
- Three buttons: Start, Pause/Resume, Stop
- Equal width buttons (min-w-[140px]) for stable layout
- Rounded corners: rounded-lg
- Shadow on buttons for depth: shadow-md
- Disabled state: opacity-50 cursor-not-allowed

**Button States** (semantic meaning through structure, not color):
- Start: Primary action button
- Pause/Resume: Secondary action, toggles label based on state
- Stop: Destructive action button

### Status Indicator
- Positioned below buttons with mt-8
- Text-center alignment
- Clear status messages:
  - "尚未上桌" (Not started)
  - "上桌計時中..." (Running)
  - "休息中（計時暫停）" (Paused)
  - "本次上桌結束" (Session ended)

### Alert/Modal
- Session summary shown on stop
- Center-screen modal overlay
- Total time display prominently shown
- Dismiss action to return to fresh state

## Interaction Patterns

**Button Behavior**:
- Disabled buttons have reduced opacity and no hover states
- Active button has subtle shadow increase
- Running state: Disable Start, enable Pause/Stop
- Paused state: Enable Start/Stop, disable Pause
- Stopped state: Enable only Start

**State Transitions**:
- Smooth, immediate visual feedback on button press
- Timer updates every 500ms for performance balance
- Status text updates synchronously with state changes

## Responsive Design

**Mobile (base)**:
- Timer: text-8xl
- Full-width buttons on small screens: flex-col gap-4
- Padding: px-4

**Desktop (md+)**:
- Timer: text-9xl
- Horizontal button layout: flex-row gap-4
- Padding: px-8
- Max-width container for focused experience

## Accessibility

- High contrast maintained throughout
- Focus states visible on all interactive elements
- Tabular nums ensure timer doesn't shift during updates
- Clear state communication through text and button states
- Touch targets minimum 44x44px
- Semantic HTML structure with proper headings

## Images
No images required for this utility application. The interface is purely functional with text and controls.