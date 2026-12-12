# quotations-ui

Customer-facing quotations app for Love Laundry. It reads quotations,
garment tags and related records from the quotation-service and renders
quotations, tags, print/export actions and related screens.

## Setup

```bash
npm install
npm run dev
```

## Environment

Copy `.env.example` to `.env` and fill in the values (the AI service URL is
required for the AI features). The default API bases are same-origin
(`/api`, `/api/bills`, `/api/user`, `/api/workers`, `/api/management`).

## Tests

```bash
npm test
```
