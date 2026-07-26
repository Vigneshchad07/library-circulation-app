# Library Circulation Register

A public library issues books on cards kept in a drawer. Finding out whether a title is available means searching the shelf, and finding out who has an overdue book means going through every card. This application solves that — it records book issues and returns, shows overdue books with fines, and identifies the most-borrowed titles so the librarian can make informed purchase decisions.

## How to Run

1. Install [Node.js](https://nodejs.org/) (v16 or later)
2. Open a terminal in this directory
3. Run `npm install` (installs Express)
4. Run `node server.js`
5. Open http://localhost:3000 in a browser

## Fields

| Field | Meaning | Values |
|---|---|---|
| issue_id | Unique auto-increment identifier | Integer |
| book_id | Identifier of the physical book | Integer |
| title | Book title | Text |
| member_name | Name of the borrowing member | Text |
| issue_date | Date the book was issued | YYYY-MM-DD |
| due_date | Date the book is due (auto-calculated as issue_date + 14 days) | YYYY-MM-DD |
| return_date | Date the book was returned (null if not yet returned) | YYYY-MM-DD or null |
| status | Derived status — computed on every read, never stored | issued / overdue / returned |
| days_overdue | Derived — number of days past due (only when overdue) | Integer or null |
| fine | Derived — overdue fine in ₹ | Integer (₹10 per day) |

## Derived Values (automatically calculated)

All derived values are computed **on every read** from the stored dates. They are never stored in the JSON file, so they can never become stale.

- **Status**: `returned` if return_date is set; otherwise `overdue` if due_date is before today, else `issued`
- **Days overdue**: `today - due_date` (only when status is overdue)
- **Fine**: ₹10 per day overdue
  - For **overdue** (not yet returned): `(today - due_date) × ₹10`
  - For **returned** late: `(return_date - due_date) × ₹10` (only if positive)
  - For **returned on time**: ₹0

### Example hand calculation

Record ID 18 — *The Art of War* issued 2022-01-15, due 2022-01-29, never returned.
- Days overdue (as of 2026-07-26): 1,639 days
- Fine: 1,639 × ₹10 = **₹16,390**

## Screenshots

![Dashboard](screenshots/dashboard.png)
*Full dashboard with stats bar, search/filter, and table*

![Add Record and Dark Mode](screenshots/add-record-dark.png)
*Adding a new issue with dark mode enabled*

![Mobile View](screenshots/mobile-view.png)
*Responsive card layout on a phone*

![Overdue Detail](screenshots/overdue-detail.png)
*Filtered to show only overdue records — ID 18 with ₹16,390 fine*

## Demo Video

[Watch the demo](demo/Library%20Circulation%20Recording.mp4)

## Not Finished

- User authentication / login
- Pagination for large datasets
- Print-friendly styles
