# Staff accounts

Import the Module 10 and portal migrations in `database/migrations/` after the marketplace tables exist. A fresh demo database also uses `01-empty-marketplace.sql` to create the shared tables and the unique email constraint.

The Administrator Portal accepts accounts with the Administrator role. Customer Support and Finance sign in to the Employee Portal with their email and password. Mithi reads the staff role from `users.role` and `m10_staff.duty`.

In the Administrator Portal, **Manage staff accounts** creates Customer Support and Finance accounts. Set each new email to a name followed by the role without spaces and `@email.com`, such as `raecustomersupportstaff@email.com` or `nicofinancestaff@email.com`. Existing Customer Support and Finance accounts can continue using their assigned addresses.

Run `php database/seeds/set-staff-passwords.php` against the classroom database to provision the three demo accounts listed in the [README](../../README.md). The seed updates a matching earlier classroom account in place when its new address is available. Use database credentials with permission to insert users and staff records and update user email, password, and status.
