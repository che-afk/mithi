# User guide and live demonstration

| Sign in as | What to demonstrate |
|---|---|
| Customer | Open **My Account → Return/Refund**. Choose an eligible item from a completed order, select a reason, enter details and attach a JPEG or PNG evidence photo up to 2 MB. Check **Notifications** for updates. |
| Seller | In Seller Center, open **Cases & Disputes** and select **Case register** or **Disputes**. Open the store's case, review the evidence, and post a response. |
| Support | Open **Disputes** in the Employee Portal. Inspect the evidence, add findings, and escalate to an administrator. |
| Finance | Open **Refund processing** in the Employee Portal, select the approved case and enter the confirmation note after checking the completed transfer. Mithi generates the payout reference when Finance saves. |
| Administrator | Open **Refund approval** in the Administrator Portal, review the evidence and case history, and approve or reject the escalated request. |

Use separate browser profiles or sign out between roles. The **Case register** includes closed cases. **Disputes** includes open and resolved appeals. Summary cards count all cases visible to the current account. Search and the status selector filter the current register.

## 15-minute presentation

| Time | Demonstration |
|---|---|
| 0–2 min | Identify Group 10's role in the marketplace. Trace a purchased item to its customer and seller on the ERD. |
| 2–5 min | Submit a customer request with evidence. Sign in as seller, inspect the image and record a response. |
| 5–8 min | Review and escalate the request as Support. Review the case history as Administrator. |
| 8–11 min | Approve the escalated request as Administrator, then record a simulated payout as Finance. Show the history, generated payout reference, notification record, and payment state. |
| 11–13 min | Open CaseService and explain the order lock, transaction and unique payout reference. Run the joined ranking query. |
| 13–15 min | Show the hosted administrator view, explain access control, and identify which shared records the other groups consume. |

## Prepare for the 5–10-minute Q&A

* **Why can an approved refund still show a paid order?** Approval authorizes finance review. A partial payout also preserves paid status until the recorded refund total equals the captured amount.
* **What prevents two finance users recording the same payout?** The transition locks the order, reads the current state and writes the ledger and payment changes together. Uniqueness applies to the return and transfer reference.
* **Why might a buyer have no eligible purchases?** Check order ownership, delivery and payment states, line value, and existing returns.
* **Where does a seller's case list come from?** Follow order_items.product_id to products.store_id and stores.owner_id. The server adds this owner restriction to every seller case query.
* **What if the dashboard cannot load?** Check database credentials, the migration, PDO MySQL, session storage, and the server log. Reload after correcting the cause.
* **How should the group show collaboration?** Keep actual commits, issue assignments, integration feedback and test results in version control. Record each member's real contribution and rehearse the whole workflow together.
