# CMS — Multi-Website Backend-as-a-Service (BaaS)

API-driven Content Management System built with **ExpressJS**, **Redis**, and **Firebase** (Firestore + Cloud Storage).

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full system design, Redis/Firebase responsibilities, authentication model, and directory structure.

## Quick Start

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the server:
   ```bash
   npm run dev
   ```

## API Overview (`/api/v1`)

- **Auth:** `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`
- **Websites:** `POST /websites`, `GET /websites`, `DELETE /websites/:websiteId`
- **Upload (`POST`):** `/content/uBLOG`, `/content/uPRODS`, `/content/uRPAPR`, `/content/uLVID`, `/content/uSVID`
- **Fetch (`GET`):** `/content/fBLOG`, `/content/fPRODS`, `/content/fRPAPR`, `/content/fLVID`, `/content/fSVID`
- **Manage:** `PATCH /content/:category/:id`, `DELETE /content/:category/:id`, `GET /content/:category/:id/versions`
