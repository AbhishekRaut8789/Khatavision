
## Customer management and bill assignment update

- Shopkeepers can view customer accounts linked to each shop from the shop ledger screen.
- Shopkeepers can generate a seven-day invitation code for a shop and copy/share it with a customer.
- Receipt confirmation includes a customer assignment selector. Bills assigned to a customer are stored with that customer's account ID.
- Shopkeepers can record a payment against a linked customer from the customer list. Payment transactions are tagged with the same customer ID.
- Customer dashboard data is filtered by the authenticated customer's ID, so it shows only linked bills and payments.
- The customer list endpoint is `GET /api/shops/:id/customers` and is protected by merchant authentication and shop ownership.

### Validation status

The backend file passes `node --check`. A frontend production build was not run because this archive does not include installed `node_modules` (Vite was unavailable in the environment). MongoDB-backed end-to-end testing still requires the user's configured `.env` and running database. The real `.env` and API secrets are intentionally not included in this ZIP.
