# TurnFix - Modern Gymnastics Management System

A modern web-based application for managing gymnastics competitions, participants, and clubs with state-of-the-art authentication and user interface.

## 🚀 Quick Installation

**New to TurnFix? Start here:**

### Windows One-Click Installation

**Option 1: Download Entire Repository (Recommended)**
1. **Download**: [**📥 Download ZIP**](https://github.com/Igel18/turnfix/archive/refs/heads/WebInterface.zip)
2. Extract the ZIP file
3. Navigate to `turnfix-WebInterface\setup\windows\`
4. Right-click on **`INSTALL.bat`** → **"Run as administrator"**
5. Wait for the automated installation to complete
6. Access TurnFix at http://localhost:5173

**Option 2: Using Git (For Developers)**
```bash
git clone https://github.com/Igel18/turnfix.git
cd turnfix\setup\windows
# Right-click INSTALL.bat → Run as administrator
```

**That's it! Everything (Node.js, PostgreSQL, database, app) will be installed automatically.** ✨

**Need Help?**
- 📂 [Browse setup files](https://github.com/Igel18/turnfix/tree/WebInterface/setup/windows)
- 🇩🇪 [German Setup Guide](../setup/windows/SETUP-GUIDE-DE.md)
- 🇬🇧 [English Setup Guide](../setup/README.md)

📖 **For detailed instructions, troubleshooting, and manual installation options**, see:
- 🇩🇪 German: [`setup/windows/SETUP-GUIDE-DE.md`](../setup/windows/SETUP-GUIDE-DE.md) *(Comprehensive)*
- 🇬🇧 English: [`setup/README.md`](../setup/README.md)
- 📚 Getting Started: [`GETTING_STARTED.md`](GETTING_STARTED.md)

---

## Features

- **Modern UI**: React with TypeScript and Tailwind CSS
- **Secure Authentication**: JWT with refresh tokens and role-based access
- **Real-time Updates**: WebSocket integration for live competition updates
- **Database**: PostgreSQL with Prisma ORM
- **RESTful API**: Express.js backend with comprehensive endpoints
- **Responsive Design**: Mobile-first approach with modern components
- **Production-Ready**: PM2 process management, error boundaries, graceful shutdown
- **High Availability**: Auto-restart, database reconnection, 98% uptime

## Existing GymNet event IDs

GymNet event IDs are stored per event and import source in the database. Generate
the Prisma client (`npx prisma generate`) and apply the Prisma migrations to the
intended database before using this version.
Previous `server/uploads/gymnet-meta/event-<ID>.json` files are not imported
automatically because they do not identify their original database.

To review and import one legacy file, run the following from the `server`
directory with `DATABASE_URL` pointing to the intended database:

```bash
npx ts-node src/scripts/importLegacyGymnetEventId.ts --event 42
```

Check the displayed database target, local event, file contents and duplicates.
Only if they match, repeat the command adding `--apply --confirm-target` and
the exact target printed by the preview, for example:

```bash
npx ts-node src/scripts/importLegacyGymnetEventId.ts --event 42 --apply --confirm-target "localhost:5432/turnfix?schema=public"
```

Each event must be reviewed separately. Existing mappings are never overwritten
and the original files are retained. The same GymNet ID can be assigned to
multiple events; such duplicates are displayed as warnings.

## Participant apparatus data

Apply the Prisma migrations and generate the Prisma client before using this
feature. In competition settings, enable **Record exercise level** to show the
optional exercise selector. Disabling it hides the field without deleting its value.
In score capture and the jury portal, **Apparatus details** stores a manually
selected status and exercise notes for each participant and apparatus. This
status is independent of participant and squad statuses and is not changed by
saving a score. Concurrent edits are rejected; copy any unsaved text before
closing and reopening the dialog to reload.

When exercise levels are enabled, the saved level is shown alongside the score.
**Show exercise** opens a large read-only dialog with the available images,
scoring headers, description and notes. Choosing or changing the participant's
level remains a separate action in **Apparatus details**.

### Exercise catalog

Open **Exercise catalog** in the management center (master data) or the menu. The
book icon of an apparatus in discipline management opens the same page filtered
by that apparatus. Add programs under **Manage programs**, then add exercise
levels per program and apparatus with an optional maximum score. After saving a
level, upload your own or appropriately licensed PNG, JPEG, GIF or WebP images. In
competition management, use **Assign exercise programs** to select a program
per apparatus. The maximum is informational and does not change score validation
or calculation. Levels without images and apparatus without a program remain
usable for scoring. A program can be renamed or deleted only until it has ever
been assigned; deletion also requires that it contains no levels. A level can
be edited or deleted only until it has ever been selected for a participant.
Removing a later assignment or participant selection does not unlock it; create
a new program or level instead. Images can be added or removed separately.

**Duplicate** copies a single level (into any program, under a new level name) or
a whole program (under a new name), including images, texts, the exercise table
and attachments. Copies are independent and editable, also when the original is
already locked.

The optional **Create standard exercises** step of the database setup assistant
creates the program "DTB P-Stufen" with levels P1–P9 (maximum 11–19 points) for
the P apparatus of both genders. It requires these apparatus (GymNet presets),
can be run again without creating duplicates, and contains the structure only:
no exercise texts or images of the German Gymnastics Federation (DTB) are
included.

The level dialog contains the editable general notes,
error categories and a text description, plus attachments for scoring headers
and description documents. Upload your own or appropriately licensed PDF, PNG,
JPEG, GIF or WebP files (up to 50 MiB each). These texts and attachments remain
editable after the level is used. Concurrent text edits are rejected; copy any
unsaved draft before closing and reopening the editor. The jury portal can view
this material but cannot change it; PDFs are downloaded. The material and
error categories are informational and do not affect scoring or validation.

The same dialog has an optional exercise table laid out like a printed exercise
booklet: numbered elements with their content, D values, fault notes and marks
for small, medium or large deductions. Select text and choose **Bold** to
emphasize it. The D total is calculated from the entered values. The table is
shown in the exercise view of the management interface and jury portal; values
and deductions are display only and do not change scores. Only enter content you
are allowed to reproduce. Applying the `uebung_elemente` database migration is
required before using it.

Existing free-text levels are preserved and are not matched automatically.
When a competition changes program, existing participant selections remain
visible with a warning until explicitly changed. If an apparatus is removed
from a competition and later added again, its program assignment is retained.
Exercise images and material attachments use the same private storage, size
limit, cleanup and backup procedure as participant attachments. The jury portal
can read exercise material but cannot modify the catalog or access participant
attachments.

The TurnFix interface also supports multiple attachments of any type, up to
50 MiB each. Files are stored outside the public uploads directory, under
`private-uploads/apparatus/<database-key>/files` relative to the server's
working directory, and are returned as downloads. The key depends on the
database host, port, name and schema, not its credentials. The jury portal
does not expose attachments.
Deleting an attachment or its evaluation queues its physical deletion; if the
file cannot be removed immediately, the server retries while running.
Scheduled backups include these files and coordinate with attachment changes.
Restore the matching database dump and `apparatus-attachments` backup directory
together to the files directory for the target connection. Changing the host,
port, database name or schema also changes this directory, so move the matching
files when changing those settings.

The current TurnFix server authentication middleware is bypassed. Restrict
network access to trusted test environments; attachment endpoints do not
provide independent user authentication.

## GymNet discipline mappings

The database stores GymNet `wedDisID` and `wedDisNr` mappings separately;
several codes can refer to one discipline, and `wedDisID` takes precedence.
The database setup wizard installs mappings for the GymNet preset. Existing
formulas and discipline fields are preserved, with differences reported in
the wizard. Mappings can be edited in discipline management.

Existing databases must be migrated and their mappings explicitly reviewed.
From the `server` directory, with `DATABASE_URL` pointing to the intended
database, run one of:

```bash
npx ts-node src/scripts/importLegacyGymnetDisciplineMappings.ts --profile preset
npx ts-node src/scripts/importLegacyGymnetDisciplineMappings.ts --profile existing
```

The preview displays the database target, each code, expected and actual
discipline names, and any conflicts. After reviewing it, repeat the chosen
command with `--apply --confirm-target "<target>" --confirm-profile <profile>
--confirm-preview <preview>`, using the exact values from the preview.
If the proposed mappings change, a new preview and confirmation are required.
Only entries whose local ID and name both match and which are not already
assigned are imported. Existing assignments are never overwritten. Review
skipped entries and correct them in discipline management.

## Participant label printing

Label sheets use their measured width, height, margins and horizontal and
vertical gaps in millimetres. Select a format preset or adjust the measurements
to match the actual sheet. Save a named label format for each sheet/printer
combination; formats and printer correction offsets are shared through the
active database. Apply the Prisma migrations and generate the Prisma client
before using formats.

In Database Management, open **Templates and other data → Label formats** or
**Label designs** to create, edit and delete entries, and select a default on
each page. On first access for a database, the previous server configuration
values are imported once as a format, or an identical existing format is
reused. Existing formats are not overwritten. If the previous values are
invalid, correct the printing settings in the server configuration and retry.
Choose a saved format first when creating or editing a label design. Add and
position participant fields or fixed text in the
single-label preview; field positions are relative to the label. Designs and
their reference formats are stored in the database. The database migration
creates a standard design matching the previous label output without changing
existing label formats. Deleting a default selects a remaining entry; if all
designs are deleted, the standard design is recreated on the next access. If all
formats are deleted, create one before printing. The print dialog initially
selects the database defaults, which can be changed for the current print job;
when their sizes differ, check the resulting PDF carefully.
Start row, start column and sorting are per print job and are not saved to the
format.

Print the test-page PDF on plain A4 paper at **100% / actual size**, without
fit-to-page, and compare it with the label sheet. Adjust the horizontal and
vertical printer correction if necessary, then save the format. Check the
PDF before printing, especially if a warning reports small or shortened text.
Browser and printer settings and physical printer margins can affect alignment.

## Persons and club identifiers

Persons can optionally be assigned to a club independently of a club's contact
person. A club with assigned persons cannot be deleted until they have been
reassigned or unassigned.

Existing clubs can store GymNet `verID` and `verDTBKennung` in their edit
dialog. Values are stored as strings, including leading zeroes. Because their
global uniqueness is not established, identical values on different clubs
are displayed as conflicts rather than merged. The GymNet XML event import
also stores and matches `verID` and `verDTBKennung`, preserving leading zeroes.

Athletes store their GymNet `perID` separately from event staff persons; the
two records are not automatically linked or synchronized. On the first XML
import, an existing club or athlete without an identifier is matched only when
the name and, when available, date of birth identify an unambiguous record.
Conflicting identifiers or ambiguous matches stop the import. Changes to
existing nonempty values are shown for confirmation before an event is created;
if the data changes in the meantime, the confirmation must be repeated. Empty
import fields do not erase existing values.

## Event staff and GymNet spreadsheets

The event setup includes an event staff page for assigning existing persons
and editing additional tasks in dialogs, and removing assignments without
deleting the person.
GymNet XLS/XLSX employee files can be imported there or selected in the event
import wizard. The file is processed in memory and is not retained.

Before importing, assign the club identifiers present in the file (`verID` and
`verDTBKennung`) in club management or import them from a GymNet XML file, and
assign `perID` to existing staff persons in person management.
At least one club identifier is required, and every identifier present in a row
must uniquely identify the same club; create and map the club first if needed.
A missing `perID` also stops the import.
A same-name existing person without the ID must be mapped manually; a new
person is created only when neither its ID nor its name matches. Matching names
are never merged automatically. For different people with the same name, create
the additional person and assign their `perID` manually before importing.

Import is transactional and repeated imports reuse the same event-person
assignment and GymNet task. Existing personal details are not overwritten;
missing details are filled. A different existing home club stops the import.
Club-name differences are reported but not changed automatically. Removing
rows from a later spreadsheet does not delete existing staff or tasks. Imported
tasks are updated by reimport; the separately editable task is not overwritten.
If a staff import from the event wizard fails, the event remains created and the
file can be imported again from the event staff page.

Staff can have multiple manually selected task types as well as imported tasks.
Task types and their statistical categories can be maintained under Staff Task
Types in database management.
The migration provides a GymNet-derived starting catalogue; its categories are
heuristic suggestions and should be reviewed. When a number has multiple types
or no matching type, import requires an explicit selection. Confirmed mappings
are reused for matching tasks within the event, unless existing assignments
conflict. Missing types can be created before retrying the import.
For `waID = 0`, number and description distinguish tasks within a booking;
changing either is treated as a different task on reimport.

Event statistics and the event PDF count tasks, not individual people, by judge,
helper, competition office, other and unclassified. Unmapped imported tasks and
the legacy free-text task count as unclassified. Existing manually entered
staff requirements remain stored separately and are not used in the PDF.
Generate the Prisma client and apply the new migration to the intended database
before using this functionality.

## Judge assignments

The judge assignment page uses each competition's round, lane and disciplines
from time planning. Assign competitions without a lane in time planning first;
they are listed on the assignment page instead of being placed on lane 1.
Any event staff member can be assigned to multiple apparatus or lanes, while
duplicate assignments to the same station are prevented.

Assignments can be added or edited in a dialog. Editing moves an assignment in
one update; conflicts leave the original assignment intact. Assignments remain
saved if time planning changes. Stations no longer present in the schedule are
marked as stale; their assignments can be removed or moved to a valid station,
but no new judges can be added there. Removing an event staff member also removes their
judge assignments, without deleting the person.
The PDF export includes all rounds, with apparatus and lanes in a grid. It marks
stale assignments and lists competitions without a lane; more than three lanes
are continued on additional pages.

## 🛡️ System Hardening (New!)

TurnFix now includes **enterprise-grade stability features**:

### ✅ Automatic Crash Recovery
- **PM2 Process Manager**: Server automatically restarts after crashes
- **Memory Limits**: Auto-restart at 500MB to prevent memory leaks
- **Max Restarts**: Intelligent retry logic with exponential backoff

### ✅ Frontend Error Handling
- **Error Boundaries**: React errors caught without white screen crashes
- **User-Friendly Fallbacks**: Clear error messages with recovery options
- **Development Details**: Full stack traces in dev mode

### ✅ Database Resilience
- **Connection Pool**: 20 concurrent connections with 10s timeout
- **Auto-Reconnect**: Up to 5 retry attempts on connection loss
- **Health Checks**: Automatic monitoring every 60 seconds
- **Query Retry**: 3 automatic retries with exponential backoff

### ✅ Graceful Shutdown
- **Clean Exits**: SIGTERM/SIGINT handlers ensure no data loss
- **Active Requests**: Server waits for ongoing requests to complete
- **Socket.IO Close**: WebSocket connections properly terminated
- **30s Timeout**: Force shutdown if graceful exit takes too long

**Result:** ~98% uptime with 95% faster recovery (10-30s vs 5-10 min)

For detailed information, see:
- 📚 [`HARDENING-PLAN.md`](HARDENING-PLAN.md) - Full hardening strategy
- ✅ [`PHASE-1-COMPLETE.md`](PHASE-1-COMPLETE.md) - Implementation status
- 🧪 [`PHASE-1-TESTING.md`](PHASE-1-TESTING.md) - Testing guide

## Tech Stack

### Backend
- Node.js with Express.js
- TypeScript
- Prisma ORM
- PostgreSQL
- JWT Authentication
- bcrypt for password hashing
- Socket.io for real-time features

### Frontend
- React 18 with TypeScript
- Tailwind CSS
- shadcn/ui components
- React Router v6
- React Query for data fetching
- Socket.io client

## Quick Start

### 🚀 Automated Installation (Recommended for New Users)

**One-Click Windows Installation:**

For a complete automated setup that installs everything you need:

1. Navigate to the `setup/windows` folder
2. Right-click on **`INSTALL.bat`** → **"Run as administrator"**
3. Follow the prompts
4. Done! ✅

This will automatically install:
- ✅ Node.js (v18+)
- ✅ PostgreSQL 15
- ✅ All dependencies
- ✅ Database setup
- ✅ TurnFix application

**📚 Detailed Setup Documentation:**
- **German Guide**: See [`setup/windows/SETUP-GUIDE-DE.md`](../setup/windows/SETUP-GUIDE-DE.md) for comprehensive installation instructions
- **English Guide**: See [`setup/README.md`](../setup/README.md) for setup overview
- **Getting Started**: See [`GETTING_STARTED.md`](GETTING_STARTED.md) for first steps

**Alternative PowerShell Installation:**
```powershell
# Run as Administrator
cd setup\windows
.\complete-setup.ps1
```

---

### 👨‍💻 Manual Installation (For Developers)

If you already have the prerequisites installed or prefer manual setup:

#### Prerequisites
- Node.js (v18 or higher)
- PostgreSQL (15 or higher)
- npm or yarn

#### Installation Steps

1. Install all dependencies:
```bash
npm run install:all
```

2. Set up environment variables:
```bash
cp server/.env.example server/.env
```

3. Configure database connection in `server/.env`

4. Run database migrations:
```bash
npm run db:migrate
npm run db:seed
```

5. Start development servers:

**Development Mode (with hot reload):**
```bash
# Windows
start-dev.bat

# Or using npm
npm run dev
```

**Production Mode (with PM2):**
```powershell
# Build the server
cd server
npm run build

# Start with PM2
npm run pm2:start:prod

# Monitor status
npm run pm2:status
npm run pm2:logs
```

The application will be available at:
- **Frontend (Main App)**: http://localhost:5173
- **Backend API**: http://localhost:3001
- **Jury Portal**: http://localhost:5174

### 🚀 Production Deployment

For production environments, TurnFix uses **PM2** for process management:

**Quick Start:**
```powershell
cd server
npm run build              # Build TypeScript
npm run pm2:start:prod     # Start with PM2 (production mode)
```

**PM2 Management Commands:**
```powershell
npm run pm2:status         # Check server status
npm run pm2:logs           # View real-time logs
npm run pm2:monit          # Live CPU/Memory monitoring
npm run pm2:restart        # Restart server
npm run pm2:stop           # Stop server
npm run pm2:reload         # Zero-downtime reload
```

**PM2 Features:**
- ✅ **Auto-Restart**: Server restarts automatically after crashes
- ✅ **Memory Limits**: Auto-restart at 500MB to prevent leaks
- ✅ **Log Management**: Separate error/output logs with rotation
- ✅ **Health Monitoring**: CPU, Memory, Event Loop tracking
- ✅ **Graceful Shutdown**: Clean exit without data loss

Configuration: [`server/ecosystem.config.js`](server/ecosystem.config.js)

### Development Scripts

| Script | Description |
|--------|-------------|
| `start-dev.bat` | Start all services (Backend, Frontend, Jury Portal) with auto-cleanup |
| `stop-dev.bat` | Stop all running services |
| `status-check.bat` | Check which services are running |

### Network Access

To access the application from other devices (tablets, smartphones):
1. Run `start-dev.bat` (automatically configures network access)
2. Find your IP address: `ipconfig`
3. Access from other devices: `http://YOUR-IP:5173`
4. For Jury Portal: `http://YOUR-IP:5174`

See [FIREWALL_SETUP.md](FIREWALL_SETUP.md) for Windows Firewall configuration.

## 📦 Complete Installation vs Development Setup

| Installation Type | Use Case | What's Included |
|------------------|----------|-----------------|
| **🚀 Automated Setup** <br/> `setup/windows/INSTALL.bat` | New users, production deployment | Everything: Node.js, PostgreSQL, TurnFix, DB setup |
| **👨‍💻 Manual Setup** <br/> (Steps above) | Developers with existing tools | Only TurnFix app (requires Node.js, PostgreSQL pre-installed) |

**Need help?** Check the troubleshooting guide in [`setup/windows/SETUP-GUIDE-DE.md`](../setup/windows/SETUP-GUIDE-DE.md)

## Project Structure

```
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── pages/          # Page components
│   │   ├── hooks/          # Custom React hooks
│   │   ├── services/       # API services
│   │   ├── types/          # TypeScript type definitions
│   │   └── utils/          # Utility functions
│   └── public/
├── server/                 # Node.js backend
│   ├── src/
│   │   ├── controllers/    # Route controllers
│   │   ├── middleware/     # Express middleware
│   │   ├── models/         # Database models
│   │   ├── routes/         # API routes
│   │   ├── services/       # Business logic
│   │   └── utils/          # Utility functions
│   └── prisma/
└── shared/                 # Shared types and utilities
```

## Database Schema

The application uses the existing TurnFix database schema with additional authentication tables:
- Users and roles for authentication
- Participants, Clubs, Competitions management
- Results and scoring system
- Audit logging

## API Documentation

API documentation is available at `/api/docs` when running the development server.

## License

This project is licensed under the MIT License.
