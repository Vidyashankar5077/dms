# Postman collection: Allsoft DMS API

A ready-to-share Postman collection for the five Allsoft Document Management endpoints used by
this front end. It is based on the collection supplied with the assignment (same endpoints,
methods, `token` header and body keys), with variables, automatic token capture, documentation
and tests added.

| File | What it is |
|---|---|
| `Allsoft-DMS.postman_collection.json` | The collection (Postman v2.1) |
| `Allsoft-DMS.production.postman_environment.json` | Real API, `https://apis.allsoft.co` |
| `Allsoft-DMS.local-mock.postman_environment.json` | Local mock API (`npm run mock:api`), mobile `9000000000`, OTP `123456` |

## Import and run

1. In Postman: **Import** and drop in the collection and one environment, then select the environment
   (top right).
2. Set `mobile_number` (production needs a number registered by Allsoft).
3. **1. Authentication → Generate OTP**, put the received OTP in `otp`, then **Validate OTP**.
   Its test script saves the token into `{{token}}`.
4. Everything in **2. Documents** sends `token: {{token}}` automatically (folder-level auth).
   For **Upload File**, select a file in the `file` row of the form-data body first.
5. **3. Error cases** shows how the API reports failures (HTTP 200 with `status: false`, and HTTP 401
   without a token).

## Verified against the live API (2026-12-16)

| Request | Real response |
|---|---|
| Validate OTP | `{ status: true, data: { token, user_id, user_name, roles } }`: token at `data.token` (collection variable `tokenPath`) |
| Document Tags | `{ status: true, data: [{ id, label }] }` |
| Search | `{ status: true, data: [row], recordsTotal, recordsFiltered }`; a row has `document_id`, `major_head`, `minor_head`, `file_url`, `document_date`, `document_remarks`, `upload_time`, `uploaded_by`, `total_count` |

* **Dates:** upload `document_date` is `DD-MM-YYYY`; search `from_date` / `to_date` must be
  `YYYY-MM-DD` (`DD-MM-YYYY` matches nothing).
* `file_url` is a pre-signed S3 link, valid for 30 minutes; it opens in a browser tab without the token.
* Upload File was not sent to the real API: there is no delete endpoint to remove a test document.

## Structure

| Folder | Requests |
|---|---|
| 1. Authentication | Generate OTP, Validate OTP (captures the token) |
| 2. Documents | Document Tags, Upload File, Search (all filters, by category, by tags, date range, page 2) |
| 3. Error cases | Unregistered number, wrong OTP, Document Tags without token, Search without token |

Every request has tests: JSON body, response time, HTTP code and the `status` flag.

## Command line

With the mock API running (`npm run mock:api`):

```bash
npx newman run postman/Allsoft-DMS.postman_collection.json \
  -e postman/Allsoft-DMS.local-mock.postman_environment.json
```

(Upload File sends no file from the command line unless you add `src` to the `file` row; the mock
API accepts that, the real API may not.)
