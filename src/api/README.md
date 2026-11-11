# Frontend API modules

`api.js` and `stockApi.js` are public entry points. Existing pages can keep their
imports. Implementations are grouped by feature so endpoint changes stay local.

| Module | Responsibility |
| --- | --- |
| `client.js` | API base, bearer authentication, JSON/uploads, errors and session expiry |
| `cache.js` | Shared stock collection storage |
| `products.js`, `categories.js`, `productGroups.js`, `brands.js`, `units.js` | Catalog APIs and existing cache behavior |
| `locations.js` | Location CRUD, bulk operations and aliases |
| `locationCache.js` | Synchronize locations with the local planogram cache |
| `stock.js`, `inventoryDocuments.js` | Stock ledger, receiving, adjustments and transfers |
| `planogram.js`, `fixtures.js`, `replenishment.js`, `stockOperations.js` | Assignments, fixtures, refill, sales, expiry and cycle counts |
| `auth.js`, `audit.js` | Authentication, users, roles and activity |
| `sales.js`, `shipping.js`, `purchasing.js` | Sales, shipments and purchase documents |
| `receivables.js`, `payables.js`, `banking.js` | Finance APIs |
| `suppliers.js`, `customers.js`, `organisation.js` | Business directories |
| `dashboard.js`, `recruitment.js`, `settings.js`, `integrations.js` | Other feature APIs |
| `legacy/` | Contracts unique to the older stock entry point |

## Imports

Existing code remains valid:

```js
import { adminProductAPI, stockAPI } from '../api/api';
```

New code can import a feature directly:

```js
import { adminProductAPI } from '../api/products';
```

Feature modules import `request` from `client.js`, never from an entry point.
This keeps dependencies directed from features to shared helpers and avoids cycles.
Keep endpoint paths, method names, payload shapes and public aliases stable.

## Shared transport and compatibility

The base is `VITE_API_BASE` with `/api` as the default, matching the Cloudflare
Worker proxy. Both entry points use the same transport. The older stock entry
point now honors that configuration too. It previously hardcoded `/api`.

Identical implementations are shared across both entry points. A few stock
implementations have different methods, endpoints or local-cache behavior; those
remain in `legacy/` to preserve existing screens. Do not replace a legacy export
with the main version without checking its callers and backend contract.

No endpoints are called on module import. Cache helpers retain existing storage
keys and update events. Offline behavior is preserved by this refactor.

After changes run `npm test` and `npm run build` from the frontend root. The API
client tests cover uploads, auth headers, validation errors, session expiry,
delayed unauthorized responses and compatibility aliases. Existing feature tests
exercise catalog persistence, location assignment/deletion and stock workflows.
