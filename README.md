# YallaDrop

Multi-vendor local delivery and fulfillment web application built with **MS SQL Server (T-SQL)**, **Node.js**, **Express**, and **Chart.js** (5-person team, Team Lead).

## What's Inside

- **Database Layer (`MS3_Database_Solution.sql`, `Team_78.sql`, `seed_data.sql`):**
  - 25 normalized tables with 37 foreign keys, 25 primary keys, 13 unique constraints, 10 check constraints, and 17 defaults.
  - 48 stored procedures, 29 inline table-valued functions, 13 scalar functions, and 13 views handling multi-vendor cart splitting, zone delivery fees, merchant approvals, rider dispatch, wallet refunds, vouchers (`dbo.Issue_Voucher`), and order reconciliation.
- **Backend & Role Portals (`server.js`, `config/db.js`, `routes/`):**
  - Express API connected to SQL Server via `mssql` / `msnodesqlv8` (SQL Auth and Windows Auth).
  - Session-based access control (`express-session`) for 4 user roles: Admins (Super Admin & Zone Admin), Partner Merchants, Delivery Riders, and Customers.
- **Frontend (`public/`):**
  - Role dashboards with Light/Dark Chart.js admin charts (zone comparison, daily revenue, rider stats), Cairo zone view, split-cart checkout, and a loyalty-quiz feature.
- **Automated Tests (`test/verify_all.js`):**
  - 38 end-to-end API and workflow integration checks runnable with `npm test`.

## Setup & Run

1. In SQL Server Management Studio (SSMS) or `sqlcmd`, run `MS3_Database_Solution.sql`, then `seed_data.sql`, then `Team_78.sql` (`LocalDeliveryMarketplace_Team_78` or `LocalDeliveryMarketplace_Team_00`).
2. Copy `.env.example` to `.env` (defaults to local Windows Authentication on `SQLEXPRESS`; SQL Server Auth options are included commented out).
3. Install dependencies and start the server:
   ```bash
   npm install
   npm start
   ```
   On Windows, you can also double-click `Start_YallaDrop.bat`.
4. Open `http://localhost:3000`.
5. Run the test suite while the server is running:
   ```bash
   npm test
   ```

## Seed Accounts

| Role | Username | Password |
| :--- | :--- | :--- |
| Super Admin | `mona.hassan` | `Pass@001` |
| Zone Admin (Maadi / Zamalek) | `karim.adel` / `hana.samir` | `Pass@002` / `Pass@003` |
| Customer | `ahmed.salem` | `Pass@017` |
| Partner Merchant | `tarek.fouad` | `Pass@004` |
| Delivery Rider | `ali.ibrahim` | `Pass@012` |