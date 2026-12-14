# Module 10 Presentation Guide

**Mithi Local E-Commerce Platform · ITP212 Final Project**  
**Module 10 · Return, Refund, and Dispute**  
**Group 10 · Sudario & Ramos**

The course handout `MITHI-Module-Roles.pdf` (page 3) identifies the five roles below. This guide uses the screens, labels, and permissions in the current Mithi implementation.

## What to present

> We’ll follow a damaged-item request from a completed purchase. The customer files it with evidence, the seller responds, Customer Support reviews and escalates it, the Administrator approves it, and Finance records the completed payout. The customer can then see the result on the same order.

## Prepare the demonstration

1. Start MariaDB in XAMPP. The [project README](../../../README.md) covers the required PHP extensions and the database packet setting for evidence uploads.
2. Use a fresh demonstration database to set up the demo orders and cases. From the `mithi` project root, run the commands below in PowerShell. They assume the local XAMPP database uses the `root` account with an empty password. Adjust the login and paths for your installation. If `marketplace/node_modules` is missing, run `npm.cmd --prefix marketplace ci` first.

   ```powershell
   $mysql = 'C:\xampp\mysql\bin\mysql.exe'
   $php = 'C:\xampp\php\php.exe'
   $demoDatabase = 'mithi_module10_demo_' + (Get-Date -Format 'yyyyMMdd_HHmmss')
   & $mysql --protocol=TCP -h 127.0.0.1 -u root -e "CREATE DATABASE $demoDatabase CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
   if ($LASTEXITCODE -ne 0) { throw 'Could not create the demo database.' }

   foreach ($migration in @('01-empty-marketplace.sql','02-module10.sql','04-portals.sql','05-marketplace.sql','07-refund-automation.sql')) {
       & $mysql --protocol=TCP -h 127.0.0.1 -u root $demoDatabase -e "source database/migrations/$migration"
       if ($LASTEXITCODE -ne 0) { throw "Could not apply $migration." }
   }

   $env:DB_DSN = "mysql:host=127.0.0.1;dbname=$demoDatabase;charset=utf8mb4"
   $env:DB_USER = 'root'
   $env:DB_PASSWORD = ''
   & $php database/seeds/demo.php
   if ($LASTEXITCODE -ne 0) { throw 'Could not seed the demo data.' }

   npm.cmd --prefix marketplace run build
   if ($LASTEXITCODE -ne 0) { throw 'Could not build the Marketplace.' }
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\RUN-WINDOWS.ps1 -MarketplacePort 8101 -SellerPort 8102 -EmployeePort 8180 -AdministratorPort 8181
   ```

3. Open the five role sessions before presenting. Use separate browser profiles for Customer Support and Finance, since they share the Employee Portal sign-in. These URLs match the presentation ports above.
4. Prepare a sample JPEG or PNG evidence photo, up to 2 MB. Use **Woven basket** on order `M10-DEMO-5` for the main walkthrough. Its seeded payment is **₱560.00** by Cash on Delivery. **Ceramic planter** on `M10-DEMO-6` is the spare purchase. In the Finance portal, verify both payments before starting the customer walkthrough.

| Role | Demo sign-in | Demo password |
| --- | --- | --- |
| Customer | `mayacustomer@gmail.com` · [Marketplace login](http://127.0.0.1:8101/login) | `Pass123` |
| Seller | `linaseller@gmail.com` · [Seller Center login](http://127.0.0.1:8102/seller/login) | `Pass123` |
| Customer Support Staff | `raecustomersupportstaff@email.com` · [Employee login](http://127.0.0.1:8180/employee-login.php) | `CSmithi123` |
| Administrator | `alexadministrator@email.com` · [Administrator login](http://127.0.0.1:8181/administrator-login.php) | `admin123` |
| Finance Staff | `nicofinancestaff@email.com` · [Employee login](http://127.0.0.1:8180/employee-login.php) | `Fmithi123` |

## Live walkthrough

Keep the generated **case number** visible when changing roles. Every presenter should search for that same case.

| Time | Role | What to show |
| --- | --- | --- |
| 0–2 min | Introduction | Introduce Group 10 and the five roles. Show the delivered order and identify the customer, purchased item, seller, and original payment. |
| 2–4 min | Customer | In **My Account → Return/Refund**, find **Woven basket** on `M10-DEMO-5` and select **File a request**. Choose **Damaged item**, describe the issue, attach the evidence photo, and select **Submit request**. Point out the confirmation, case number, and **Under review** status. |
| 4–6 min | Seller | Open **Cases & Disputes → Case register** in Seller Center. Search for the case, select **View**, and open the evidence. Under **Update case**, choose **Post seller response**, enter your findings, and select **Save update**. |
| 6–8 min | Customer Support Staff | Open **Disputes** in the Employee Portal. Review the photo, seller response, and case history. Use **Add support response** to record the findings. Reopen the case, select **Escalate to administrator**, enter the reason for escalation, and select **Save change**. |
| 8–10 min | Administrator | Open **Refund approval**. Find the escalated case and review the evidence, original payment, and audit history. Select **Approve request**, enter a decision note, and select **Save change**. |
| 10–12 min | Finance Staff | Open **Refund processing**. Check the approved amount against the original payment. For the classroom simulation, select **Start payout** and record a note. Then select **Record completed refund** and enter a unique demo transfer reference and confirmation note. Show the completed payout reference and **Refunded** status. |
| 12–15 min | Customer and closing | Return to **My Account → Return/Refund** and refresh the tab. Show **Refunded** beside the item, then open **Notification** to show the refund update. Close by tracing the same case number through its evidence, decision, and payout record. |

### Optional automatic approval example

Use **Ceramic planter** on order `M10-DEMO-6` for this example before filing a manual request on the same item. Verify its ₱390 payment. The demo customer has several seeded cases, so in **Refund Automation Settings**, set the 30-day prior request limit to a value above the number of existing cases. Submit a **Refund only** request for **Damaged item**, confirm the as-received condition, and attach two different photos for the item and packaging. The case should show **Automatically approved** and appear in **Refund processing**. Open **Automated Refund Logs** to see the decision before starting and recording the simulated payout.

### Optional dispute or rejection example

All six demo orders appear in **Payment verification**. Fresh demo payments are pending except for `M10-DEMO-4`, which has a completed refund. For a Finance-only demo, find `M10-DEMO-2` (**Handwoven table mat**) in **Payment verification** and verify its pending **₱320.00 GCash** payment. Then open its approved case in **Refund processing**, start the payout, and record it with a unique demo transfer reference.

Open `M10-DEMO-3` (**Stoneware cup**) in **Disputes** to show the seeded dispute record and timeline. For a second live decision, use `M10-DEMO-6` and choose **Reject request** at the Administrator step. The customer can then see **Rejected** on that item.

## Points to explain to the panel

| Question | Answer grounded in the system |
| --- | --- |
| How does a buyer know what happened? | The order card shows the current review or approval status. **Payout processing** appears when Finance starts a payout, and **Refunded** appears after Finance records the completed transfer. Notifications carry case updates. |
| What makes an item eligible? | The item must belong to the signed-in customer, come from a paid and delivered order, have refundable value, and have no existing request for that purchased line. Standard requests must be filed within seven days of delivery and require confirmation of the item condition and return restrictions. Customers can report defects and other covered product issues after seven days. |
| Who makes the decision? | The seller responds and Customer Support documents findings. The Administrator decides escalated requests. Finance can record a payout after approval. |
| Where does the money move? | Finance uses the payment channel for the transfer. Mithi records its confirmation reference and reconciles the order and payment records. |
| How are duplicate payouts prevented? | The server locks the order, checks the current state and prior refund amounts, and commits the payout and related updates together. The database permits one payout record per case. |
| How do the modules share data? | The case links to the purchased item and order. It uses the marketplace’s customer, seller, product, order, payment, and notification records. |

For the technical portion, trace `orders` → `order_items` → `returns`, then point to evidence, history, and payouts in the [Module 10 ERD](../../diagrams/module10-erd.svg) and [case service](../../../back-end/src/Features/Resolution/CaseService.php). If the panel asks for reporting, run the [refund ranking query](../../../database/reports/module10.sql) on the demo database.

## Rehearsal check

- Confirm all five accounts open the intended workspace. Verify the payment for `M10-DEMO-5` and check that **File a request** appears.
- Verify that the evidence opens for the seller and that the escalated case reaches **Refund approval**.
- Record the simulated payout and check the generated reference, customer status, and notification.
- Seed a fresh demo database for another full run. A purchase already used for a request shows its current status on the order card.
