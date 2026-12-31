# InvoiceGuard AI
AI-assisted invoice processing with PDF extraction, validation, duplicate checks, and human review.

InvoiceGuard AI is a full-stack accounts-payable web application for uploading supplier invoice PDFs, extracting and editing invoice data, validating results, detecting duplicates, and approving or rejecting invoices for clerical review.

## Problem and objectives

Manual invoice entry creates missing fields, arithmetic errors and duplicate payments. This application provides real PDF uploads, database-backed invoice records, configurable Gemini/OpenAI extraction, OCR fallback and a human review workflow. Approval is a review-state change only and does not execute a payment.

## Features

- Responsive React/Vite/Tailwind SaaS dashboard
- Drag-and-drop PDF upload with 10 MB and PDF validation
- Real PDF preview
- PDF text extraction and Tesseract OCR fallback
- Gemini or OpenAI structured extraction
- Editable supplier, invoice and amount fields
- Backend/frontend validation and duplicate warnings
- Searchable, filterable invoice history
- Approve/reject workflow
- Payment tracking with clerk audit history and overdue indicators (no payment gateway)
- MongoDB persistence and dashboard statistics

## Technology stack

React 18, Vite, Tailwind CSS, Axios, React Router and Lucide React; Node.js, Express, Mongoose and MongoDB; Multer; pdf-parse; Tesseract.js; Poppler `pdftoppm` for OCR PDF conversion.

## Architecture

Browser -> React frontend -> Express REST API -> Mongoose/MongoDB and local secure upload directory. PDF processing reads the stored PDF, tries text extraction, invokes OCR if text is insufficient, sends text to a configured AI provider, normalizes JSON, validates fields and checks duplicates.

## Folder structure

```text
invoiceguard-ai/
  frontend/
    public/
    src/components/
    src/pages/
    src/services/
    src/hooks/
    src/utils/
  backend/
    config/
    controllers/
    middleware/
    models/
    routes/
    services/
    utils/
    tests/
    uploads/
  sample-data/
  .gitignore
  package.json
```

## Installation

Requirements: Node.js 18+ and npm. MongoDB is required for normal operation. Local MongoDB or MongoDB Atlas can be used.

```powershell
cd D:\invoice
npm install
npm run install:all
```

### Backend setup

```powershell
cd D:\invoice\backend
copy .env.example .env
npm install
npm run dev
```

Set `MONGODB_URI` to a running MongoDB instance and `JWT_SECRET` to a unique random value of at least 32 characters. Generate a value with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and keep it only in `backend/.env` or your deployment secret store. The backend listens on port 5000.

### Frontend setup

```powershell
cd D:\invoice\frontend
npm install
npm run dev
```

The frontend is available at `http://localhost:5173`.

To start both from the workspace root:

```powershell
npm install
npm run dev
```

### Vercel frontend deployment

Deploy the `frontend` directory as a Vite project. Use `npm run build` as the build command and `dist` as the output directory. After deploying the backend, set this Vercel environment variable and redeploy:

| Variable | Value |
|---|---|
| `VITE_API_URL` | `https://<your-backend-host>/api` |

This value is a public API URL, not a secret. The frontend defaults to `/api` for local development. Do not put database credentials, AI keys, or `JWT_SECRET` in Vercel's frontend variables.

The Express backend must be hosted separately. Configure its environment on the backend host: `MONGODB_URI`, `JWT_SECRET`, `FRONTEND_URL` (the deployed Vercel origin), and the selected AI provider/key. Let the host provide `PORT` when applicable. Set the Vercel `VITE_API_URL` only after you know the backend's public HTTPS URL.

The backend currently stores uploaded PDFs on its local filesystem. Free web-service filesystems can be ephemeral, so uploaded invoices may disappear after restarts or redeploys. Use synthetic invoices for a demo; do not deploy real council invoices until persistent, access-controlled file storage and the council's data-handling approval are in place. Scanned-PDF OCR also requires Poppler's `pdftoppm` binary on the backend host.

## Environment variables

| Variable | Purpose |
|---|---|
| `PORT` | Backend port, default 5000 |
| `VITE_API_URL` | Public API base URL for the deployed Vite frontend; include `/api` |
| `MONGODB_URI` | MongoDB connection string |
| `FRONTEND_URL` | Allowed frontend origin |
| `JWT_SECRET` | Private signing secret for authentication tokens; at least 32 characters |
| `AI_PROVIDER` | `gemini` or `openai` |
| `GEMINI_API_KEY` | Google Gemini API key |
| `GEMINI_MODEL` | Gemini model name |
| `GEMINI_FALLBACK_MODEL` | Alternate Gemini model used after primary-model overload |
| `OPENAI_API_KEY` | OpenAI API key |
| `OPENAI_MODEL` | OpenAI model name |
| `AI_TIMEOUT_MS` | AI request timeout from 10000 to 180000 ms; default 120000 |

Never commit `.env`. Keys remain server-side.

## Authentication and account provisioning

InvoiceGuard requires sign-in. Create the first administrator from an interactive terminal after configuring the backend environment:

```powershell
cd D:\invoice
npm run create-admin --prefix backend
```

The command prompts for the administrator name, email and a password of at least 12 characters; password input is hidden. Administrators can provision accounts through `POST /api/auth/users` with a signed-in admin token and a JSON body containing `displayName`, `email`, `password`, and optional `role` (`clerk` by default). Login is `POST /api/auth/login`; the frontend keeps the signed token for the current browser tab. Logging out revokes that server-side session. Invoice and dashboard APIs require a valid session.

If an account password is forgotten, run `npm --prefix backend run reset-password` from an interactive terminal, enter that account's email, and choose a new password. The command hides password input and revokes that user's existing sessions.

## MongoDB setup

Local: install MongoDB Community and start the service, then use `mongodb://127.0.0.1:27017/invoiceguard`.

Atlas: create a database, allow your IP, create a database user and set `MONGODB_URI` to the Atlas connection string.

## AI setup

Gemini:

```dotenv
AI_PROVIDER=gemini
GEMINI_API_KEY=your_key
GEMINI_MODEL=gemini-3.8-flash
GEMINI_FALLBACK_MODEL=gemini-3.6-flash
```

OpenAI:

```dotenv
AI_PROVIDER=openai
OPENAI_API_KEY=your_key
OPENAI_MODEL=gpt-4o-mini
```

The AI prompt requires JSON and null values. Responses are parsed, validated and normalized. No fake extraction substitutes are used.
Temporary AI provider overload and rate-limit responses are retried up to two times with short backoff delays.

## PDF and OCR workflow

The PDF MIME type and extension are checked on upload, the file header is verified as `%PDF-`, and the file is limited to 10 MB. `pdf-parse` extracts text first. If fewer than 100 characters are extracted, InvoiceGuard uses `pdftoppm` to render pages and Tesseract.js OCR. Poppler must be installed and `pdftoppm` available in `PATH` for scanned PDFs on Windows.

## Validation

The backend requires supplier name and invoice number, validates invoice/due dates, requires a valid three-letter currency when provided, requires non-negative numeric amounts and compares total against subtotal + tax + charges - discounts. Critical issues block approval; total mismatches remain visible warnings.

## Duplicate detection

Supplier and invoice numbers are normalized by removing punctuation and extra whitespace and uppercasing text. Only a matching normalized supplier and normalized invoice number is an automatic duplicate. A matching number from a different supplier or missing identifying fields is not an automatic duplicate and is flagged for manual review.

## API documentation

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Sign in and create a server-side session |
| GET | `/api/auth/me` | Retrieve the signed-in account |
| POST | `/api/auth/logout` | Revoke the current session |
| POST | `/api/auth/users` | Provision an account (administrator only) |
| GET | `/api/payments` | List approved/rejected invoices with payment status and overdue information |
| GET | `/api/payments/:id/history` | Retrieve payment status history |
| PATCH | `/api/payments/:id` | Mark an approved invoice payment pending or paid |
| POST | `/api/invoices/upload` | Upload PDF |
| POST | `/api/invoices/:id/extract` | Extract text and AI data |
| GET | `/api/invoices` | Search/filter invoice history |
| GET | `/api/invoices/:id` | Retrieve invoice |
| PUT | `/api/invoices/:id` | Save corrections |
| POST | `/api/invoices/:id/validate` | Run validation |
| POST | `/api/invoices/:id/approve` | Approve reviewed invoice |
| POST | `/api/invoices/:id/reject` | Reject invoice |
| GET | `/api/invoices/:id/pdf` | Preview stored PDF |
| GET | `/api/dashboard/stats` | Dashboard statistics |

## Testing

```powershell
cd D:\invoice
npm test
```

The test suite covers validation, normalization, AI response parsing, authentication, payment authorization/history, and duplicate scenarios. Payment updates require an approved invoice and record the authenticated clerk; marking paid requires a payment date and transaction reference. No payment gateway is connected.

## Sample data

`sample-data/invoices.json` documents fictional complete, missing-information, duplicate and scanned invoice fixtures. Replace or add real PDF files to `backend/uploads` only for local demonstration; uploaded PDFs are ignored by Git.

## AI usage documentation

- GitHub Copilot was used for code suggestions and implementation assistance.
- ChatGPT/Copilot reasoning was used for planning and technical explanations.
- Gemini or OpenAI is used at runtime for real invoice extraction.
- All application output remains subject to human review.
- AI-generated code and extracted fields require manual verification.

## Known limitations

- OCR requires Poppler `pdftoppm` in `PATH` and may need Tesseract language data.
- MongoDB must be available unless tests use `mongodb-memory-server`.
- LLM extraction quality depends on document clarity and provider availability.
- Invoice matching is supplier-name and invoice-number based; it cannot resolve all legal-entity aliases.
- No banking or payment integration is implemented.
- Hosted storage is not provided; uploads use the backend filesystem.

## GitHub publishing

Create a GitHub repository, then run:

```powershell
cd D:\invoice
git init
git add .
git commit -m "Build InvoiceGuard AI"
git branch -M main
git remote add origin https://github.com/YOUR_USER/invoiceguard-ai.git
git push -u origin main
```

Confirm `.env` and `backend/uploads` are ignored.

## Final submission checklist

- [ ] MongoDB configured
- [ ] AI credentials configured
- [ ] Frontend and backend start successfully
- [ ] PDF upload/preview tested
- [ ] OCR tested with Poppler
- [ ] Duplicate workflow tested
- [ ] Human editing and validation tested
- [ ] Approval/rejection tested
- [ ] Automated tests run
- [ ] No `.env` or uploaded PDFs committed
