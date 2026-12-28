--- 
description: TurnFix v2.0 - Full-Stack Gymnastics Competition Management System (Node.js/Express/React/PostgreSQL)
---

# TurnFix v2.0 Development Guidelines

**Version**: 2.1 | **Last Updated**: 2026-12-28

## 🎯 Project Overview

**TurnFix** is a modern full-stack web application for managing gymnastics competitions, replacing a legacy Qt/C++ desktop application while maintaining database compatibility.

### Technology Stack
- **Backend**: Node.js, Express, TypeScript, Prisma ORM
- **Frontend**: React, TypeScript, Tailwind CSS, Vite
- **Database**: PostgreSQL, including migration support for existing installations
- **Process Management**: PM2
- **Platform**: Windows (primary), with cross-platform considerations
- **Supported Node.js versions**: Check `newWebBased/package.json` and the CI matrix; the current minimum is 22.12 and CI tests Node 22 and 24.

### Architecture Principles
- **Backend**: RESTful API with consistent field mapping (camelCase client ↔ snake_case database)
- **Frontend**: Component-based architecture with unified templates and patterns
- **Real-time**: Socket.io for live competition updates
- **Deployment**: Production mode serves frontend from backend (Port 3001)

---

## 📋 Core Development Rules

### Database & Legacy Compatibility
- Schema changes are allowed when required. Preserve existing names and legacy compatibility wherever possible; assess and explicitly document any unavoidable incompatibility with the Qt/C++ application or existing installations.
- Read `newWebBased/server/prisma/schema.prisma` and the relevant models **before** writing or changing any database query. Use the exact existing names; use legacy conventions (`var_name`, `int_id`, `bol_flag`, etc.) for intentional additions.
- Keep Prisma schema and versioned migrations consistent. Do not rewrite an already applied migration; create a new migration. Prefer additive, data-preserving changes and include any required data migration.
- Test upgrades from an appropriately baselined existing schema with representative data, and test a fresh installation where relevant. Check data preservation, constraints and application behavior. Use only a verified isolated test database.
- Review backup, restoration and upgrade implications before changing an existing database. Follow `documentation/newWebbased/setup-datenbanksicherung.md` and `documentation/newWebbased/backup-restore.md`; verify the target, schema and backup before baselining an existing database. Obtain explicit approval before destructive operations.
- Use `prisma migrate deploy` for the documented installation/upgrade workflow, not `prisma db push`: migrations can contain data changes and triggers that `db push` does not apply. Do not assume every migration has a safe rollback.
- Prefer Prisma for database operations; use parameterized SQL when necessary for migrations or functionality Prisma cannot express. Account for database objects Prisma does not represent, including triggers and intentionally enforced foreign keys.
- Treat legacy `.cpp`, `.h`, and `.ui` files as reference only. Understand existing behavior, but fix legacy bugs in the web application rather than copying them.
- PM2 restarts can take several minutes on Windows. Do not shorten an existing `kill_timeout` without investigation, and do not add `DATABASE_URL` to the PM2 config: it belongs in the server `.env`.

### Field Mapping Convention
**All routes must map database fields to client-friendly names:**
```typescript
// Database (snake_case) → Client (camelCase)
int_disziplinenid → id
var_name → name 
bol_m → maleAllowed
bol_w → femaleAllowed
```
**Reference**: See `API_ROUTE_MISMATCHES.md` for complete mapping patterns

### Autonomy & Workflow
- ✅ **NO permission needed** to make code changes
- ✅ Restart server/client when needed, but first check whether doing so would disrupt another user or an existing service.
- ✅ **NO permission needed** to run builds/tests
- ✅ **AUTO-COMMIT** when user says "looks good", "approved", or similar
- ✅ Implement real behavior, but use synthetic fixtures for tests and verify the database target before making changes.

### Existing Routes
Before changing these established routes, inspect their current behavior and preserve it unless the requested change requires otherwise:
- http://localhost:5173/regions
- http://localhost:5173/associations
- http://localhost:5173/clubs
- http://localhost:5173/participants
- http://localhost:5173/disciplines
- http://localhost:5173/events

---
### Shared code and logic ###
Shared code and logic should be used across the application. For example, if there is a function that calculates the age of a participant based on their birthdate, this function should be defined in a utility file and used wherever the age needs to be calculated. This ensures consistency and reduces code duplication.
Shared code across server, client and jury-portal should be placed in the `turnfix/newWebbased/shared` folder. This can include utility functions, types, constants, etc. that are used in multiple parts of the application. For example, a function to calculate the age of a participant based on their birthdate could be defined in `shared/utils/ageCalculator.ts` and imported wherever needed.

## 🎨 UI Design System

### Unified Component Architecture
#### Filter Sections
EventParticipants uses `ParticipantFilters` with a grid layout and the established header styling. Filter sections should follow the same visual conventions.

#### Help 
Help content should be provided via a separate section that follows the established design patterns in the application. This includes consistent header styles, and responsive layouts, colour, Icons, and so on. To open the Help section there must be a help button in the page header that toggles the visibility of the Help section.
check example at
http://localhost:3001/time-planning?eventId=59
There should be a template available for all pages.

#### Page views / Pagination
For large datasets, load a bounded page initially and return pagination information such as
      pagination: {
        total,
        limit: query.limit,
        offset: query.offset,
        hasMore: query.offset + query.limit < total
      }
to the template. Show pagination controls and ensure search, filtering and sorting cover the full dataset, not just the current page. For small datasets already loaded in full, client-side pagination is also acceptable.

#### Component Reusability
Always look for existing patterns and components before creating new ones.
eg Gander Badge component is used in multiple places.
eg use UnifiedDialog for all dialogs.
eg use UnifiedPageHeader for all page headers.
eg use existing filter sections and the relevant page template for filters.
eg use the existing table patterns and `SortableTableHeader` for sortable tables.
eg use BlueInfoBox, YellowInfoBox, RosaInfoBox, RedInfoBox for info boxes.
eg use Pagination component for pagination.
eg use Card component for cards.
eg use WizardModal component for wizard modals.

#### Core Templates
1. **EventManagementTemplate.tsx** - Base template for all event-related pages
   - UnifiedPageHeader (title, actions, breadcrumbs)
   - UnifiedDataView (table/card/grid views)
   - Existing filter section (consistent styling and behavior)
   - Pagination component

2. **Page Layout Pattern**
   ```tsx
   <div className="max-w-7xl mx-auto p-6">
     {/* All pages use this container */}
   </div>
   ```

#### Component Standards

**Headers**:
- Use `UnifiedPageHeader.tsx` for all pages
- Consistent title, icon, and action button placement

**Data Views**:
- **REQUIRED**: Table view (default)
- **REQUIRED**: Card/Grid view (toggle button)
- **REQUIRED**: View switcher button
- Example: Participants page smart pagination
- In Table View, use sortable columns with clear indicators 
- In Table view, don't mix informations in a column. Only show one type of information in one Column (e.g., Name, start number, club) 


**Filtering**:
- Reuse the relevant page template and existing filter components; keep search and filter controls consistent with comparable pages.
- Always include "Reset" button
- Filter section always defined (template controls visibility)

**Forms & Dialogs**:
- Follow "Edit Discipline" pattern: Card with form inside
- Use controlled components with proper state management
- Validation with clear error messages
- Use `UnifiedDialog.tsx` for all modal dialogs
- Wizard modals should use `WizardModal.tsx` for consistent multi-step flows 

**Info Boxes** (Contextual Help):
- 🔵 **BlueInfoBox**: General information/help
- 🟡 **YellowInfoBox**: Workflow guidance/process steps  
- 🟠 **RosaInfoBox**: Warnings/cautions
- 🔴 **RedInfoBox**: Errors/critical issues

**Tables**:
- Reuse the established table styling and components, such as `SortableTableHeader` where sorting is supported.
- Actions column **always last**
- Show only needed action buttons (modify, delete)
- Consistent field display (e.g., age only, not birthdate)

#### Localization (i18n)
- **ALL UI text must be localized** (no hardcoded strings)
- UI text is checked against hardcoded strings in unit test noHardcodedUiStrings.test.ts
- Use `t('key.path')` from `useTranslation` hook
- Translation files: `client/src/i18n/locales/{de|en}.json`
- Gender values: Use German backend values ('männlich', 'weiblich', 'gemischt')

#### Performance Best Practices
- Select client-side or server-side pagination according to dataset size and the existing page pattern.
- Avoid unbounded requests for large datasets; server-side search, filtering and sorting must operate across all matching records.

#### Necessary vs Optional UI Fields #### 
- Only show fields that are necessary for the user to see in the UI. Do not show all fields from the database if they are not needed. For example, only show the age of a participant, not their birthdate. Only show the name of a club, not its address or contact information. This keeps the UI clean and focused on what the user needs to know.

#### Necessary database fields ####
- Show fields users need to supply; fields populated automatically or with defaults need not be exposed solely because they are required in the database.
- Mark required user inputs with a red star. Optional user inputs have no required mark and may be left empty; ensure validation matches the actual API and database rules.
---

#### Unified Elements 
### Export Menu (for CSV, XML, PDF, and other export formats like printing labels)
- **Export Menu**: Provides options to export data in various formats such as CSV, XML, PDF, and printing labels. It should be consistently used across the application for all export functionalities.
- Always on the same position across the application for consistency.
- Should have a consistent visual style (e.g., color, icon) across the application.
- Should have a clear and descriptive consistent label or icon to indicate its purpose.

### New / Add Button (for creating new entries)

- **New / Add Button**: Provides a way to create new entries or add new items. It should be consistently used across the application for all creation functionalities.
- Always on the same position across the application for consistency.
- Should have a consistent visual style (e.g., color, icon) across the application.
- Should have a clear and descriptive consistent label or icon to indicate its purpose.

### Wizard / Assistend Button (for guided actions) 
- **Wizard / Assistend Button**: Provides a way to guide users through complex actions or multi-step processes. It should be consistently used across the application for all guided functionalities.
- Always on the same position across the application for consistency.
- Should have a consistent visual style (e.g., color, icon) across the application.
- Should have a clear and descriptive consistent label or icon to indicate its purpose.


## 🔧 Technical Specifications

### PowerShell Environment
**User runs PowerShell 7+**:
- ❌ **DO NOT** use `&&` for command chaining
- ✅ **USE** `;` (semicolon) instead
- ❌ **DO NOT** use `curl`
- ✅ **USE** PowerShell cmdlets (e.g., `Invoke-WebRequest`)

### Server Configuration

#### Port Configuration
- **Development**:
  - Backend API: Port 3001
  - Frontend (Vite): Port 5173
  - Jury Portal: Port 3002 (standalone)
  
- **Production** (PM2):
  - Main Application: Port 3001 (backend + frontend served together)
  - Jury Portal: Port 3002

**Reference**: `FRONTEND_SERVING_IMPLEMENTATION.md`

#### PM2 Process Management
**Configuration**: `newWebBased/ecosystem.config.js`. Inspect the current configuration rather than assuming timeout values.

**Port Availability**:
- Identify the process holding a port before taking action. Do not terminate an unrelated or shared process.
- Inspect `server/src/utils/portChecker.ts` and `server/src/index.ts` for current behavior.

### Time Handling 🕐
**CRITICAL**: Local timezone for TIME columns

```typescript
// ✅ CORRECT: Local timezone
const date = new Date(1970, 0, 1, hours, minutes, seconds);
const hours = date.getHours();
const minutes = date.getMinutes();

// ❌ WRONG: UTC conversion causes offset
const date = new Date(`1970-01-01T${time}Z`);
const time = date.toISOString().split('T')[1];
```

**Rationale**: PostgreSQL TIME columns store "wall-clock time" without timezone info. Always use local time methods (`getHours()`, `getMinutes()`) not UTC methods (`toISOString()`).

**Reference**: Point 109 implementation (commit 211334c5)

### Debug Mode
**Enable**: Set `DEBUG=true` in environment variables

**Behavior**:
- Additional console logging (server & client)
- Display database primary keys in UI
- Verbose error messages
- Hidden by default in production

**Implementation**:
```typescript
if (process.env.DEBUG === 'true') {
  console.log('🔍 DEBUG:', data);
}
```

---

## 📊 Data Mapping & Integration

### GymNet XML to TurnFix Mapping

#### Disciplines
```xml
<Discipline name="Boden" m="True" f="False" gymnetid="200" turnfixid="74"/>
<Discipline name="Pferd" m="True" f="False" gymnetid="210" turnfixid="31"/>
<Discipline name="Ringe" m="True" f="False" gymnetid="220" turnfixid="50"/>
<Discipline name="Sprung" m="True" f="False" gymnetid="230" turnfixid="71"/>
<Discipline name="Barren" m="True" f="False" gymnetid="240" turnfixid="72"/>
<Discipline name="Reck" m="True" f="False" gymnetid="250" turnfixid="46"/>
<Discipline name="Sprung" m="False" f="True" gymnetid="260" turnfixid="71"/>
<Discipline name="Stufenbarren" m="False" f="True" gymnetid="270" turnfixid="68"/>
<Discipline name="Schwebebalken" m="False" f="True" gymnetid="280" turnfixid="73"/>
<Discipline name="Boden" m="False" f="True" gymnetid="290" turnfixid="74"/>
<Discipline name="Minitrampolin" m="True" f="True" gymnetid="630" turnfixid="77"/>
<Discipline name="Gerätebahn A" m="True" f="True" gymnetid="915" turnfixid="75"/>
<Discipline name="Gerätebahn B" m="True" f="True" gymnetid="916" turnfixid="76"/>
```

#### Gender Mapping
```xml
<!-- Competition Gender -->
<waGeschlecht>1</waGeschlecht> → TurnFix: male
<waGeschlecht>2</waGeschlecht> → TurnFix: female

<!-- Participant Gender -->
<perGeschlecht>1</perGeschlecht> → TurnFix: male
<perGeschlecht>2</perGeschlecht> → TurnFix: female
```

**Note**: Some disciplines accept both genders (configurable in UI).

### Configuration Management
- ❌ **DO NOT** use hardcoded values in code
- ✅ **USE** database values when possible
- ✅ **USE** configuration files (editable in UI) when database not suitable
- Configuration page: http://localhost:5173/configuration

---

## 🧪 Testing & Quality
### Testing Strategy
- Always write tests for new features and bug fixes to ensure that the application behaves as expected.
- On adding new features, ensure nearby existing functionality is not broken. Write tests to ensure existing functionality remains intact.

## Unit tests ##
- Use Vitest for unit testing of client components and utilities
- Use Jest for unit testing of server components


## Integration tests ##
- Use Jest for server API and database integration tests, following `newWebBased/server/jest.config.js`; use Vitest for client integration tests.
- Server Jest creates and removes a per-run database. Verify its configuration and privileges before running tests; never point destructive setup or teardown scripts at an unknown or shared database.

## End-to-end tests ##
- Use Playwright for end-to-end testing of critical user flows (e.g., creating a competition, adding participants, generating PDFs, check score input validation, check score input jury-server, check placement of participants, etc.)
- Test files located in `client/e2e/`
- Use `test-runner.js` for running tests in different modes (real, integration, pages, components)
- Use `npm run e2e` to run all end-to-end tests, and `npm run e2e:headed` for debugging with a visible browser
- Check for correct localization, field mapping, and UI behavior in tests
- check for correct sign of fields, field is necessarry, field is not necessarry, field is only
- check for correct handling of edge cases (e.g., missing data, invalid input, etc.)
- folder structure for e2e tests:
e2e/
  setup/
    create-event.setup.ts       # ← Event A: via API erstellen (immer gleiche Daten)
    import-event.setup.ts       # ← Event B: via GymNet-XML Import
  fixtures/
    test-data.ts                # Konstanten: Namen, Scores, erwartete Ergebnisse
    state.ts                    # Typen + Lade-Helfer für gespeicherten State
  tests/
    score-entry.spec.ts         # Nutzt Event A oder B
    results.spec.ts             # Prüft Platzierungen
    navigation.spec.ts          # UI-Navigation

- Always check the tests after making changes to ensure that existing functionality is not broken and that new features are properly covered by tests. This is critical for maintaining the stability and reliability of the application as it evolves. 
- E2E tests take a long time to run, so unit and integration tests should be written to cover as much logic as possible, and E2E tests should focus on critical user flows and edge cases.

### Test Strategy
```bash
# Run all tests with coverage
npm test -- --coverage

# After making changes
npm test
```

**Rules**:
- ✅ Run tests after changes
- ✅ Create new tests for new functionality
- ✅ CI must report failing tests, builds, lint and migrations as failures; do not mask them with success-shaped fallbacks.
- ❌ **NEVER** commit real participant/athlete data
- ❌ **DO NOT** commit real or sensitive data. Synthetic, non-sensitive fixtures may be committed when needed for tests.

### Build Process
```powershell
# Server
cd server
npm run build

# Client  
cd client
npm run build

# Both (from server directory)
npm run build:all
```

### Code Quality
- Keep changes focused on the task. Refactor code when needed for correctness or reuse; identify unrelated improvements separately rather than mixing them into the change.
- **TEMPORARY FILES**: `*_simple`, `*_debug`, `*_temp` files:
  - Use consistent naming conventions
  - If simple version works better, consider replacing old one
  - Document in code why temporary version exists

**Archive Pattern**: Old/unused files moved to `_archive/` folders (see Point 29 implementation)

### Separation of Concerns (SoC) - Point 122
**File Size Guidelines**:
- ✅ **< 200 lines**: Perfect, no action needed
- ✅ **200-400 lines**: OK, consider splitting if logical
- ⚠️ **400-800 lines**: Should be refactored
- ❌ **> 800 lines**: Must be refactored immediately
- 🚨 **> 1500 lines**: Critical, urgent refactoring required

**Standard Structure for Large Pages**:
```
pages/
└── PageName/
    ├── index.tsx                    (Main Component, ~200-300 lines)
    ├── PageName.types.ts            (TypeScript interfaces/types)
    ├── components/                  (Page-specific components)
    │   ├── ComponentA.tsx          (~150-300 lines each)
    │   ├── ComponentB.tsx
    │   └── ComponentC.tsx
    └── hooks/                       (Page-specific custom hooks)
        ├── usePageData.ts          (~150-250 lines each)
        ├── usePageFilters.ts
        └── usePageValidation.ts
```
**When refactoring large files**: 
Use the previous code snipet because it works well to separate concerns.


**When to Split**:
1. **Types**: Always extract when > 5 interfaces
2. **Hooks**: Extract data fetching, filtering, validation logic
3. **Components**: Extract forms, tables, dialogs > 150 lines
4. **Utils**: Extract helper functions used multiple times
In folder turnfix/newWebbased/cliend/src/utils for client 
in folder turnfix/newWebbased/server/src/utils for Server 
And use them as well. 

**Benefits**:
- ✅ Better maintainability and readability
- ✅ Easier testing (unit test individual pieces)
- ✅ Better code reusability
- ✅ Fewer merge conflicts in team work
- ✅ Easier code reviews

**Example**: EventParticipants.tsx (1936 lines) → Split into 11 focused files averaging ~180 lines each

---

## 📦 PDF Export

### Implementation
- Use `pdfUtils` functions for PDF generation
- Templates defined in database (`tfx_urkundenlayouts`)
- Field mapping: Use actual field values, not DB column names
- Reference: Certificate Layouts page (http://localhost:5173/certificate-layouts)

---

## 🔄 Live Updates

### Real-time Data Synchronization
- **Socket.io**: For live updates during competitions
- **Cache-Busting**: Client refreshes on data changes
- **Invalidation**: Clear query cache after mutations

**Example**:
```typescript
// After update, invalidate cache
queryClient.invalidateQueries(['/time-planning']);

// Emit socket event (server)
io.emit('competition-updated', { id, data });
```

---

## 🗺️ Project Structure

### Paths
```
Server:  c:\Users\prudlo\source\repos\turnfix\newWebBased\server
Client:  c:\Users\prudlo\source\repos\turnfix\newWebBased\client
```

### Key Directories
```
server/
  src/
    routes/         # API endpoints
    utils/          # Helper functions
    middleware/     # Express middleware
    db/             # Prisma client & connection
  prisma/
    schema.prisma   # Prisma schema; keep in sync with versioned migrations

client/
  src/
    pages/          # Route components
    components/     # Reusable UI components
    i18n/           # Translations (de.json, en.json)
    utils/          # Client utilities
```

---

## 🚨 Critical Learnings from Production

### Issue: Race Conditions in Dialogs
**Problem**: Validation errors showing before data loads (Point 23)

**Solution Pattern**:
```typescript
// ❌ WRONG: Validates immediately
disabled={formData.items.length === 0}

// ✅ CORRECT: Only validates when data loaded
disabled={saving || (items.length > 0 && formData.items.length === 0)}
```

**Reference**: `FIX_DISCIPLINE_VALIDATION.md`

### Issue: Port Blocking on Restart
**Problem**: PM2 restart leaves old process running, blocks port

**Approach**:
- Inspect the current PM2 configuration and allow sufficient time for a graceful shutdown.
- Identify the specific blocking process and avoid terminating unrelated services.
- Use the repository's current documented startup method when validating startup or restart behavior.

**Reference**: Point 109 (commit 211334c5)

### Issue: Timezone Offsets
**Problem**: Times saved with UTC, displayed in local time (1-hour offset)

**Solution** (already implemented):
- Use local timezone for ALL time operations
- Never use `toISOString()` for TIME columns
- Use `getHours()`/`getMinutes()` consistently

**Reference**: Point 109 implementation, custom instructions section "Time Zone Handling"

### Issue: Field Mapping Mismatches
**Problem**: API returns database fields, client expects camelCase

**Solution Pattern**:
```typescript
// Backend: Map in SQL query
SELECT 
  int_disziplinenid as id,
  var_name as name,
  bol_m as "maleAllowed"
FROM tfx_disziplinen

// OR: Map in JavaScript
const mapped = {
  id: row.int_disziplinenid,
  name: row.var_name,
  maleAllowed: row.bol_m
};
```

**Reference**: `API_ROUTE_MISMATCHES.md`

---

## 📚 Documentation References

### General Guides
- documentations must be located in the `turnfix/documentation/newWebbased` folder
- pictures of the UI are located in `turnfix/documentation/newWebbased/images/ui-screenshots`


### Implementation Guides
- `FRONTEND_SERVING_IMPLEMENTATION.md` - Production deployment
- `API_ROUTE_MISMATCHES.md` - Field mapping patterns  
- `FIX_DISCIPLINE_VALIDATION.md` - Dialog validation patterns
- `FIREWALL_PLATFORM_INFO.md` - Windows-specific features
- `PRIORITY_FIXES_LOG.md` - Complete fix history

### Setup & Deployment
- `setup/windows/SETUP-GUIDE-DE.md` - Windows installation guide
- `PRODUCTION_DEPLOYMENT.md` - Production setup
- `NETWORK_SETUP.md` - Network access configuration

### Development Tracking
- `newWebBased/Instructions.md` - Detailed feature tracking (3200+ lines)
- Point-based system for feature development
- Commit history with meaningful messages
- don't add documentation to the instrucons.md. Only use it for feature tracking.

---

## ✅ Commit Guidelines

### When to Commit
**Auto-commit when user says**:
- "looks good"
- "approved"  
- "sieht gut aus"
- "passt"
- Similar affirmative phrases

### Commit Message Format
```
[Action] Point [Number]: [Brief description]

[Detailed description]
- [Change 1]
- [Change 2]
- [Change 3]

Files modified:
- [file1]
- [file2]
```

**Example**:
```
Fix Point 109: Time Planning UI improvements and timezone handling

- Added edit buttons for competition start times with PencilIcon
- Moved "Durchgang hinzufügen" button to header
- Standardized view toggle buttons (Durchgänge, Zeitstrahl, Gantt, Rotation)
- Fixed timezone handling: consistent local timezone for reading and writing
  * Changed from UTC (toISOString) to local time (getHours/getMinutes)
  * Times now save and display correctly without offset
- Improved server restart diagnostics without terminating unrelated processes

Files modified:
- client/src/pages/TimePlanning.tsx
- server/src/routes/competitions.ts
- server/src/routes/timePlanning.ts
- server/src/index.ts
- server/ecosystem.config.js
```

---

## 🎓 Best Practices Summary

### DO ✅
- Map database fields to client-friendly names
- Use EventManagementTemplate for event pages
- Localize ALL UI text
- Use local timezone for TIME columns
- Test after changes
- Write meaningful commit messages
- Use Prisma for database operations
- Follow existing component patterns
- Add debug logging when helpful and keep them behind DEBUG flag (don't delete the debug logs) do not use process.env.NODE_ENV. Use debug.ts instead. 
- Document complex logic
- **Apply SoC (Separation of Concerns)** for files > 400 lines
- Write small modular functions which can be reused across components 
- Use separate components for complex UI parts
- Use separate types files (e.g. `PageName.types.ts`)
- Extract custom hooks for data fetching, filtering, validation
- Write small modular functions which can be reused across components 
- use separate components for complex UI parts
- use sepaerate types files (e.g. ScoreCapture.types.ts)
- use same icons across the application for the same actions (e.g. pencil icon for edit, trash icon for delete, etc.)
- Use the same patterns for similar features (e.g. edit discipline, edit club, edit participant, etc.)
- Use the same patterns for similar UI elements (e.g. filter sections, page headers, dialogs, etc.)
- Use the same patterns for similar workflows (e.g. creating a new entity, editing an existing entity, deleting an entity, etc.)
- Use the same patterns for similar data handling (e.g. field mapping, error handling, loading states, etc.)
- Use the same patterns for similar API interactions (e.g. fetching data, updating data, deleting data, etc.)
- Use the same patterns for similar UI interactions (e.g. button placement, form layout, etc.)
- Use the same patterns for similar user flows (e.g. creating a new competition, adding participants, generating PDFs, etc.)  

### DON'T ❌
- Change the database schema without a migration, upgrade validation, or a plan for existing data
- Use hardcoded values
- Mix age and birthdate displays
- Use UTC for TIME columns
- Commit real participant data
- Use `&&` in PowerShell commands
- Change established route behavior without a task-related reason
- Modify legacy C++ files
- Ignore TypeScript errors
- Skip localization

---

## 🔍 Troubleshooting Quick Reference

**Port blocked**: Identify the owning process and investigate before stopping it; do not terminate unrelated processes.

**Timezone offset**: Check if using local time methods (`getHours`) not UTC (`toISOString`)

**Field mapping error**: Verify SQL aliases or JavaScript mapping matches client expectations

**Translation missing**: Add keys to both `de.json` and `en.json`

**Build fails**: Check for TypeScript errors, ensure dependencies installed

**PM2 restart loop**: Check logs in `server/logs/`, verify port availability

---

**End of TurnFix v2.0 Development Guidelines**



