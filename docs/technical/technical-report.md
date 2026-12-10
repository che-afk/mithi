# Technical report

## Scope and relationships

The marketplace retains its existing user, shop, product, order, payment, notification and return records. The accompanying ERD shows the module's tables and the shared entities it touches. The marketplace table definitions required for the standalone module and their foreign keys are in database/migrations/01-empty-marketplace.sql. The add-on keeps the existing four-value returns.status contract.

| Module data | Key and dependency |
|---|---|
| m10_details | One optional row per return. The request type and original description depend on the return ID. |
| m10_events | Each event belongs to one return and one actor. IDs order successive events even if timestamps coincide. |
| m10_evidence | The evidence ID identifies one private image. A return can own several rows; the submission form accepts one image. |
| m10_disputes | The return ID identifies one appeal, complaint and optional resolution. A null resolution means open. |
| m10_payouts | One confirmation per return. A unique provider reference prevents reuse across cases. |
| m10_staff | One duty per dedicated marketplace account. |

The extra tables separate independently changing facts. User names and current shop owners come from joins. Order line items retain purchase-time product names and prices from the shared schema. The audit note is a historical snapshot of what the actor submitted. A product removed from the catalog can lose its seller association; an administrator can still review its case. Legacy order-level cases have no item attribution and remain outside seller queues.

![Module 10 entity relationships](../diagrams/module10-erd.svg)

The [complete physical relationship diagram](../diagrams/marketplace-erd.svg) includes the marketplace tables and Module 10 additions. Each arrow points from a child foreign key to its parent. Standalone tables have no declared foreign keys.

## PHP architecture

The browser posts form data to front-end/api.php. Api validates the method, CSRF token, signed-in user, and uploaded evidence. SessionAuth verifies marketplace password hashes, applies a short failed-login lockout, rotates session IDs, and resolves effective roles. CaseService encapsulates queries and permitted transitions; its constructor receives the current user and a Database object. Database owns the PDO connection, parameter binding, and the transaction boundary. HttpError extends RuntimeException to carry expected client-facing errors; unexpected failures roll back and are logged server-side.

## Workflow decisions

* A customer may open one case per purchased line on a delivered, paid order. The line covers its entire quantity. A return request asks to send an item back; a refund-only request asks for a monetary adjustment. Both follow the same review workflow. Physical collection and parcel tracking belong to the block's delivery implementation.
* Sellers review cases for their stores and post a response. Customer Support reviews evidence, documents findings and escalates cases. Administrators approve or reject escalated requests. After a rejection, a customer can open one dispute for Support to review and escalate. An open dispute takes precedence over the underlying request status.
* Finance records an external payout after confirming it with the payment provider. The module makes no bank transfer. Refund value is the line subtotal after its proportional order discount, truncated to centavos, capped at the order total. Shipping, tax and rounding residues are excluded.
* A single paid capture matching the order total is required for payout recording. The service rejects a missing/zero refund value, an unreconciled payment, a duplicate transfer reference, or cumulative refunds above capture. A partial refund leaves the order paid. Full reimbursement updates orders.payment_status and payments.status together. An imported row without a valid amount requires finance reconciliation before recording.
* Notifications are inserted for the customer and linked seller on case changes, excluding the actor. Each change records the acting user and note in m10_events. Separate web applications can read the same shared tables. An integrated block-wide deployment and end-to-end tests of other groups' interfaces require the block's applications.

## Integrity, access and performance

All module tables use InnoDB and foreign keys. Case creation locks the purchase to serialize repeated submissions; transitions lock the order before checking state and prior refunds. Approval, payout reference, full-payment reconciliation, audit entry and notifications commit together for their respective operation. Duplicate payouts roll back. Private evidence is served through the same record-level authorization used for case details. PHP error display should be disabled on the host.

The m10_item_status index supports purchase-level lookups, and the event index starts with the return ID for chronological history. database/reports/module10.sql includes a joined report with per-store rankings and an EXPLAIN example. Inspect the plan with realistic row counts and compare rows examined. The classroom register fetches the role's accessible cases and filters and pages them in the browser. For larger datasets move search, counts and pagination into the scoped SQL query.

Back up the full database using a transaction-consistent InnoDB dump, including evidence blobs, before migration and on a scheduled cadence. For example, use mysqldump --single-transaction --hex-blob -u backup_user -p mithi_v2 > mithi-backup.sql. Keep backups private and periodically restore one to a separate database. Verify record counts, foreign keys, history, and an evidence download there before relying on recovery.

## Demonstration evidence

The included test exercises all five roles over HTTP with a real SQL database, including both request types, evidence byte retrieval, seller response, rejection, appeal, administrator decision, successful payout, status history, CSRF rejection and repeated payout prevention. Run it only on a disposable database. A unique transfer-reference conflict verifies rollback by reading back the second case's approved status.
