# 撲克上桌計時器 (Poker Session Timer)

## Project Overview
A professional poker session timer application with Traditional Chinese interface. Tracks gaming sessions with precise timing, pause/resume functionality, and session persistence across page refreshes.

**Status**: ✅ MVP Complete  
**Last Updated**: November 20, 2025

## Key Features
- ⏱️ **Precise Timer**: HH:MM:SS format with tabular numbers for stable display
- ▶️ **Session Control**: Start, pause/resume, and stop with semantic color buttons
- 💾 **Session Persistence**: State maintained across page refreshes using backend storage
- 📊 **Session Summary**: Alert dialog showing total session time on completion
- 🎨 **Dark Theme**: Clean, modern UI matching original design specifications
- 📱 **Responsive**: Mobile-first design with desktop optimizations

## Architecture

### Tech Stack
- **Frontend**: React 18 + TypeScript + TailwindCSS + Shadcn UI
- **State Management**: TanStack Query v5
- **Backend**: Express.js + TypeScript
- **Storage**: In-memory (MemStorage)
- **Routing**: Wouter

### Data Model
```typescript
TimerSession {
  id: string           // Auto-generated UUID
  elapsedMs: number    // Accumulated elapsed time
  status: "stopped" | "running" | "paused"
  lastUpdated: number  // Unix timestamp of last update
}
```

### State Management Strategy
- **Client-side**: `runAnchor` (transient) tracks when session entered running state
- **Backend**: Stores only `elapsedMs`, `status`, `lastUpdated` (no startTime)
- **Display Calculation**: `elapsedMs + (Date.now() - lastUpdated)` when running
- **Persistence**: Session restored on page refresh with correct elapsed time

### API Endpoints
- `GET /api/session` - Fetch current session (returns null if none)
- `POST /api/session` - Create/update session
- `DELETE /api/session` - Clear session on stop

## Project Structure
```
client/
  src/
    pages/
      timer.tsx          # Main timer page component
    components/ui/       # Shadcn UI components
    App.tsx             # Router configuration
    index.css           # Global styles & elevation utilities

server/
  routes.ts             # API route handlers
  storage.ts            # In-memory storage implementation

shared/
  schema.ts             # Zod schemas & TypeScript types

design_guidelines.md    # UI/UX design specifications
```

## Design System

### Colors (Semantic)
- **Primary** (Green): Start/Resume actions
- **Accent** (Yellow): Pause actions
- **Destructive** (Red): Stop actions
- **Muted**: Status text and secondary information

### Typography
- **Timer Display**: 8xl/9xl, bold, tabular-nums, wide tracking
- **Title**: 2xl/3xl, medium weight
- **Buttons**: Base size, medium weight
- **Status**: Base size, muted color

### Spacing
- Container: max-w-2xl, responsive padding (px-4/px-8)
- Element gaps: gap-4 (buttons), space-y-8/12 (vertical)
- Button sizing: min-w-[140px], h-12

### Component Usage
- `<Button>` with semantic variants for actions
- `<AlertDialog>` for session summary
- Lucide icons (Play, Pause, Square)
- Proper disabled states during pending operations

## User Flow
1. **Initial State**: Timer shows 00:00:00, only Start button enabled
2. **Start Session**: Click "上桌" → timer begins, status shows "上桌計時中..."
3. **Pause**: Click "休息" → timer freezes, status shows "休息中（計時暫停）"
4. **Resume**: Click "上桌" again → timer continues from paused time
5. **Stop**: Click "下桌" → summary dialog shows total time, timer resets
6. **Persistence**: Refresh page during active/paused session → timer restores correctly

## Testing
✅ End-to-end tests passed (all 24 verification steps)
- Start, pause, resume, stop functionality
- Timer accuracy and display updates
- Session persistence across refresh
- Button state management
- API integration

## Recent Changes
**November 20, 2025**:
- Implemented correct session persistence architecture
- Removed `startTime` from persisted schema
- Fixed session restoration to calculate elapsed time correctly
- Added comprehensive error handling with toast notifications
- All mutations await confirmation before updating UI
- Tested and verified all timer operations work correctly

## Future Enhancements (Next Phase)
- Session history tracking
- Statistics dashboard (total play time, average session)
- Session notes (table stakes, winnings/losses)
- Export functionality (CSV/JSON)
- Duration milestone alerts
- Multiple simultaneous timers
- PostgreSQL database for permanent storage

## Development Commands
```bash
npm run dev          # Start development server (port 5000)
npm install <pkg>    # Use packager_tool instead
```

## Notes
- Session state is in-memory only (resets on server restart)
- Timer updates every 500ms for smooth display
- All text/UI in Traditional Chinese (zh-Hant)
- Design follows Material Design principles for utility apps
- Adheres strictly to design_guidelines.md specifications
