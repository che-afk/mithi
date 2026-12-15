# Mithi Marketplace and Module 10

The marketplace from `mithi-main` lives in `marketplace/`. It shares the Mithi V2 database with the Employee and Administrator portals. Module 10 uses the same users, stores, orders, payments and notifications throughout the workflow.

For the five-role live demo, see the [Module 10 presentation README](docs/guides/module-10/README.md).

## GitHub and deployment

The GitHub Actions build checks PHP syntax and builds the marketplace from its lockfile. On pushes and manual runs, the `mithi-build` artifact contains the application source and the compiled `marketplace/dist/` files.

A running deployment requires a PHP 8.1+ host with PDO MySQL, fileinfo and mbstring, plus a MySQL-compatible database. Set `DB_DSN`, `DB_USER` and `DB_PASSWORD` on the host. Set `DB_SSL_CA` to the required CA file when the database uses TLS. Apply the database migrations and use the demo seeds only on a disposable demo database.

Route the marketplace and seller PHP API requests through the same origin as their React assets. The PHP routers and Windows launcher show the local routing layout. GitHub Pages serves static files and cannot run the PHP application. [GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)


### Deploy on Render

The Render Blueprint in [render.yaml](render.yaml) builds one Docker web service from this repository. Set the database connection values in Render's environment settings and use the included CA when connecting to TiDB. The container listens on port 10000 and exposes `/healthz`.

On the Render hostname, the marketplace starts at `/`, Seller Center at `/seller/login`, Employee Portal at `/employee/`, and Administrator Portal at `/administrator/`. The hosted paths use separate sign-in sessions for each workspace.

## Run with XAMPP and VS Code

1. Start MySQL or MariaDB in XAMPP and select your `mithi_v2` database. For a fresh database, create it in phpMyAdmin and import [01-empty-marketplace.sql](database/migrations/01-empty-marketplace.sql). On an existing Mithi V2 database, start with the migrations that are still pending.
   In XAMPP, set `max_allowed_packet=4M` in the MariaDB `[mysqld]` configuration to support evidence uploads up to 2 MB.
2. Apply [02-module10.sql](database/migrations/02-module10.sql) and [04-portals.sql](database/migrations/04-portals.sql) if those features are missing. Then apply [05-marketplace.sql](database/migrations/05-marketplace.sql) and [07-refund-automation.sql](database/migrations/07-refund-automation.sql). Apply migration 07 to existing Module 10 databases before using the updated application.
3. Configure the shared database in `back-end/config/settings.php` using [settings.example.php](back-end/config/settings.example.php). You can also set `DB_DSN`, `DB_USER` and `DB_PASSWORD` in the shell. PHP 8.1 or newer and Node.js 22.12 or newer are required.
4. From the project root in PowerShell, build the marketplace, provision the classroom staff accounts, and start the four workspaces.

   ```powershell
   npm.cmd --prefix marketplace ci
   npm.cmd --prefix marketplace run build
   php database/seeds/set-staff-passwords.php
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\RUN-WINDOWS.ps1
   ```

   If PHP is unavailable on PATH, use your XAMPP PHP executable for the seed command, for example `& "C:\xampp\php\php.exe" database/seeds/set-staff-passwords.php`. The launcher accepts `-MarketplacePort`, `-SellerPort`, `-EmployeePort` and `-AdministratorPort`. Press Ctrl+C to stop the servers.

| Workspace | Sign-in or landing page |
|---|---|
| Marketplace | [127.0.0.1:8001](http://127.0.0.1:8001/) |
| Seller Center | [127.0.0.1:8002/seller/login](http://127.0.0.1:8002/seller/login) |
| Employee | [127.0.0.1:8080/employee-login.php](http://127.0.0.1:8080/employee-login.php) |
| Administrator | [127.0.0.1:8081/administrator-login.php](http://127.0.0.1:8081/administrator-login.php) |

For a classroom walkthrough with ready-made purchases, run `database/seeds/demo.php` on a fresh, disposable database in place of the staff-only seed. The marketplace demo accounts are `mayacustomer@gmail.com` and `linaseller@gmail.com`. Both default to `Pass123`. Set `DEMO_PASSWORD` before seeding to use a different password. The seed provides two delivered items without existing cases, `M10-DEMO-5` and `M10-DEMO-6`. Verify their payments in the Finance portal before filing requests.

To populate the marketplace homepage with sample products and their bundled photos, run `php database/seeds/marketplace-products.php` after applying the migrations. The catalog seed can be run again without duplicating listings.

## Staff login accounts

| Portal | Role | Email | Demo password |
|---|---|---|---|
| Administrator | Administrator | `alexadministrator@email.com` | `admin123` |
| Employee | Customer Support Staff | `raecustomersupportstaff@email.com` | `CSmithi123` |
| Employee | Finance Staff | `nicofinancestaff@email.com` | `Fmithi123` |

Sign in with your staff email and password. Mithi reads your role from your account. In the Administrator Portal, **Manage staff accounts** creates Customer Support and Finance accounts. Use your name followed by the role without spaces, as in the table. See [staff account setup](docs/database/staff-accounts.md) for details.

## Workspaces

- **Employee Portal** hosts announcements, notifications, and the tools assigned to Customer Support or Finance.
- **Administrator Portal** hosts transaction monitoring, financial reports, disputes, refund approval, announcements, and staff account management.
- **Refund Automation Settings** lets the Administrator change the default ₱500 automatic approval limit, the ₱3,000 Customer Support threshold, eligible reasons, category profiles, and the recent request limit. Eligible refund-only requests at or below the Administrator’s limit reach Finance directly. The automatic approval limit uses the requested refund amount. The Customer Support threshold uses the paid item value. Food and other perishable requests receive priority in the review queue.
- **Automated Refund Logs** shows the original decision, applied limits, and case history. The Administrator can overturn automatic approval before a payout is in progress or after Finance confirms failure.
- **Refund processing** lets Finance start a payout, record a confirmed failure, or record a completed transfer with its confirmation reference. Mithi records the payout after Finance verifies it through the payment channel. The checkout currently has no provider refund API integration.
- Customer **Purchase History** lists items from completed orders. Customers file requests from **My Account → Return/Refund** by selecting an eligible completed item and attaching a JPEG or PNG up to 2 MB per photo. Fragile items need a separate packaging photo to qualify for automatic approval. Partial refunds use the remaining discounted item balance. Checkout saves the purchased category for evaluation so later listing edits do not change the category of an existing purchase. The order serves as proof of purchase. Standard requests are open for seven days after delivery, and customers can report product issues after that window. Updates appear in **Notifications**. Seller Center includes **Case register** and **Disputes** under **Cases & Disputes**.
- Payments, stores, and categories use shared marketplace records.

## Project structure

| Folder | Contents |
|---|---|
| `marketplace/` | React marketplace, seller workspace and their PHP endpoints |
| `front-end/` | Staff login, portal and Resolution Desk entry pages, and the API entry point |
| `front-end/assets/` | Brand logo, local fonts, shared and page-specific styles, and browser scripts |
| `back-end/src/` | Session auth, HTTP routing, database access, portal and resolution features |
| `back-end/views/` | Shared Employee and Administrator Portal template |
| `back-end/config/` | Database connection settings |
| `database/migrations/` | Marketplace schema and feature migrations |
| `database/seeds/` | Demo fixtures and staff-account setup |
| `database/reports/` and `database/setup/` | Reporting SQL and example database grants |
| `docs/` | Branding, technical notes, diagrams, database guidance, and user guide |
| `tests/` | Module 10 HTTP workflow checks |

See the [user guide](docs/guides/user-guide-and-defense.md) and [technical report](docs/technical/technical-report.md) for the case workflow and database relationships.


## Module 10 role responsibilities and permissions

These Module 10 responsibilities follow the ITP212 project role matrix: Customers submit return/refund requests with reasons and evidence and track status; Sellers review requests and respond; Customer Support Staff review evidence and document disputes; Finance Staff monitor refund status and reconcile records; Administrators approve or reject escalated requests.

The application enforces these actions in the server-side case service. Customer Support can add case notes and escalate unresolved cases. Only the Administrator can approve or reject an escalated case. Finance can record a payout only after approval. Sellers can respond to requests belonging to their own stores. Customers can view and submit requests belonging to their own orders.

The staff account form has separate first-name and last-name fields for all employee roles. Names are stored together in the existing `users.name` column to preserve the current database structure. Deleting a staff account deactivates it (`users.status='suspended'`) rather than erasing historical case records. Login password fields include a show/hide control.
