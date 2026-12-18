# The Impossible Shop — UX contract

> The LocalStorage demo workflow described below is historical. Current account, marketplace, wallet and ownership state comes from the Backend API; see [INTEGRATION_REPORT.md](INTEGRATION_REPORT.md).

## Phase 4 account routes

Login and registration use the existing cookie-session API and Zustand store. Registration validates confirmation and the Backend password rules in the form. Successful access returns to the requested protected route, or opens the collection after direct sign-in; failures appear in the form and in the shared feedback toast. Profile, collection and wishlist remain behind `RequireAuth` and share one account navigation with a mobile menu and sign-out action. Profile editing updates only the existing display name and bio fields. Collection shows products whose Backend owner ID matches the signed-in user. Wishlist is distinct from likes and uses the persistent wishlist API. Search, market, rarity and listing filters operate on these account-specific product sets; unlisted items never show a sale price. Home, Market and Product Detail routes retain their approved layouts.

## Canonical UI map

| Capability | Canonical owner | Source of truth | Allowed variants | Verification |
|---|---|---|---|---|
| Select/Listbox | native | This contract | Browser and operating system popup | Keyboard and mobile browser smoke test |
| Form | Native labeled fields with shared domain validation | `src/services/domain.ts` | Submission, review, report, listing | Vitest and browser smoke test |
| Scrollbar | Global application stylesheet | `src/styles.css` | Browser default geometry | Mobile browser smoke test |
| Toast | `FeedbackProvider` | `src/components/Feedback.tsx` | Success and error | Browser smoke test |
| CRUD | Zustand commit and pure domain operations | `src/store/useShop.ts` and `src/services/domain.ts` | Submit, trade, list, moderate | Vitest and browser smoke test |

Native selects are intentional: this prototype accepts platform-owned popup geometry and language for demo user, market, rarity, sort and rating controls. Textareas use non-resizable fields with enough initial height for a short response and scroll internally for longer input.

- Routes: home, each market, product detail, wishlist, collection, creator, submission, wallet, admin. Navigation remains available on all screens.
- A trade is confirmed in an app dialog, then balances, owner, listing status, and transaction history change in one state operation. An acquired item leaves the sale listings until its new owner lists it.
- A failed action leaves state unchanged and shows a toast. Import failure preserves current data. Browser storage failure preserves current in-memory state.
- Only an owner may list or unlist an artifact. A buyer cannot acquire their own, an unlisted, or an unaffordable artifact.
- Admin mode is a developer simulation. It gates the admin screen and approval/report actions in the client only.
- Submissions appear as pending, approved or rejected. Approval creates a unique product owned by the submitter, initially not for sale.
- Search/filter/sort are local, immediate controls on a market page. Empty results provide a way back to the unfiltered route.
- User content is rendered as React text, never interpreted as HTML. Import JSON is checked for schema and referential integrity before replacing state.
- Demo state persists in one localStorage key. Export, import and reset are available in the Developer panel.
