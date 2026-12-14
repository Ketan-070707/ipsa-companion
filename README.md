# IPSA Companion

**A private academic dashboard for engineering students.** Plan your day, calculate weighted averages, and see what a future exam would change before you take it.

[Français](README.fr.md) · [Windows setup](docs/installation.md) · [Demo video](docs/demo.webm) · [Test report](docs/collaboration/TEST_REPORT.md)

![Dashboard with fictional records, a course schedule and grade trend](docs/dashboard.png)

Independent student project. No affiliation with or endorsement by IPSA. All screenshots and examples use fictional data. The interface and student guides are in French.

## Try it locally

Install Node.js 24 LTS or 26 and Python 3.11+. On Windows, extract the repository into a dedicated folder, double-click **Installer_IPSA_Companion.bat**, then **Demarrer_IPSA_Companion.bat**. Or run the following from the repository root.

```sh
npm ci --ignore-scripts
npm run build
python backend/server.py --open
```

Open [the local app](http://127.0.0.1:4174/). Select **Mode démo → Créer mon espace** to replace the fictitious workspace. Everything works without an API key. Back up your records in **Paramètres** before switching browsers or devices.

## What you can do

- Customize dashboard widgets, switch themes, search with Ctrl+K and check upcoming classes and reminders.
- Review local ICS, CSV and text PDF imports before applying changes. Reimport to compare records, detect duplicate IDs and see explicit cancellations.
- Configure subject weights and ECTS, model resits and compensation, and find the minimum mark needed to reach a target. Simulations stay separate from saved results.
- Manage coursework in list, calendar or Kanban view. Track attendance, attach documents, plan exam preparation and calculate departure times from your own estimates.
- Install a PWA, reopen cached modules offline and transfer a backup manually. Optional integrations support local intent detection with Ollama and a short-lived, permissioned Noor API.

![What-if simulator with fictional grades](docs/simulator.png)

## How it works

React, TypeScript, Vite, Lucide, Recharts and IndexedDB run in the browser. The Python standard-library server binds to loopback and serves the production build. It keeps no database of grades. All three weighting stages use deterministic TypeScript functions. The assistant uses these same functions.

Direct school sign-in, continuous multi-device or external calendar sync, paid AI providers and an AeroStudy launch integration are outside this release. PDF extraction needs selectable text and human review. Local reminders depend on the app running. Academic rules are personal assumptions until independently verified. An iPhone requires a separate HTTPS origin.

See [architecture](docs/architecture.md), [import formats](docs/imports.md), [grade calculations](docs/grades.md), [privacy](SECURITY.md), [contribution guide](CONTRIBUTING.md) and [roadmap](ROADMAP.md).

## License status

MIT is proposed for the original code, subject to the owner's approval. No open-source license is granted yet. Dependencies and typefaces retain their respective licenses.
