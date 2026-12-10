# BlockVote

> A full-stack, production-grade electronic voting system built with **React**, **Node.js**, **MongoDB**, **Redis**, and optional **Ethereum blockchain** integration. Features two-factor authentication, real-time vote tracking, a complete admin dashboard, and an immutable audit trail.

<p align="center">
  <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react" />
  <img src="https://img.shields.io/badge/Node.js-18+-339933?logo=node.js" />
  <img src="https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb" />
  <img src="https://img.shields.io/badge/Redis-6+-DC382D?logo=redis" />
  <img src="https://img.shields.io/badge/Blockchain-Mock%20%7C%20Ethereum-627EEA?logo=ethereum" />
  <a href="assets/brag.mp4" target="_blank">
    <img src="https://img.shields.io/badge/Demo-Watch%20Video-FF0000?logo=youtube&logoColor=white" alt="Demo Video" />
  </a>
</p>

---

## Table of Contents

- [Features](#features)
- [Demo Video & Screenshots](#demo-video--screenshots)
- [System Requirements](#system-requirements)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [1. Clone / Download](#1-clone--download)
  - [2. Set Up the Backend](#2-set-up-the-backend)
  - [3. Set Up the Frontend](#3-set-up-the-frontend)
  - [4. Run Both Servers](#4-run-both-servers)
- [Default Credentials (Demo)](#default-credentials-demo)
- [User Flows](#user-flows)
  - [Voter Flow](#voter-flow)
  - [Admin Flow](#admin-flow)
- [Tech Stack](#tech-stack)
- [Architecture Diagram](#architecture-diagram)
- [Environment Variables Reference](#environment-variables-reference)
- [Detailed Documentation](#detailed-documentation)

---

## See it in action 🎬

[![BlockVote Demo](assets/download.gif)](assets/brag.mp4)

---

## Features

### For Voters
- 🔐 **Passwordless Aadhaar + 2FA Login** — Voter ID + Last 4 Digits of Aadhaar (UIDAI sandbox style), followed by a 5-minute 6-digit OTP
- 🗳️ **Statewide Ballot & Booth Verification** — voters authenticate against their assigned Karnataka polling booth
- ✅ **Verifiable Digital Receipt** — on-screen scannable QR code, blockchain transaction hash (`txHash`), print support, and automated PDF receipt email
- 🔒 **Multi-Layer Double-Vote Prevention** — instant *"Vote Already Cast"* popup at login, atomic concurrency locking, back-button guard, and smart-contract enforcement

### For Admins
- 📊 **Live Overview Dashboard** — real-time voter count, votes cast, and turnout percentage
- 👥 **Voter Management** — add, search, unlock locked accounts, and delete unvoted voters (roll edits automatically blocked while election is open)
- 🏛️ **Candidate Management** — add and remove candidates per booth or statewide
- 🏢 **Booth Management** — create booths and toggle their active/inactive status
- 📈 **Persistent Election Results** — real-time bar chart and grouped 1-row-per-booth breakdown that persists across restarts
- 🔄 **Election Control** — open and close the election with one click
- 📋 **Full Audit Log** — every action (login, anonymized vote, lockout, admin change) is permanently recorded
- 📡 **Real-time Updates** — results and stats update live via WebSockets (Socket.io)

### System-level
- 🛡️ **Rate limiting** on all API endpoints (`login`, `verify-otp`, `resend-otp`, `/api`)
- 🔑 **JWT token blacklisting** on logout (via Redis with in-memory fallback)
- 🔏 **Helmet** secure HTTP headers
- ⛓️ **Blockchain mode** — switch between Mock (default) and live Ethereum / Ganache (`VotingSystem.sol`)
- 📧 **Email OTP & PDF Receipts** via Gmail SMTP (`nodemailer`, `pdfkit`, `qrcode`)

---

## Demo Video & Screenshots

### 🎬 Demo Video
Click the badge below to watch the video demonstration of the application:

<p align="left">
  <a href="assets/brag.mp4" target="_blank">
    <img src="https://img.shields.io/badge/▶%20Watch%20Demo-Video%20Walkthrough-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Watch Demo Video" />
  </a>
</p>

---

### 📸 Application Screenshots

#### 🔐 Authentication & 2FA Flow
| Login Page | OTP Verification |
|---|---|
| ![Login Page](screenshots/Login_Page.png) | ![OTP Verification](screenshots/OTP_Verification.png) |

#### 🗳️ Voter Experience
| Election Voting Page | Voting Confirmation | Transaction Receipt |
|---|---|---|
| ![Election Voting](screenshots/Voter/Election_Voting.png) | ![Voting Confirmation](screenshots/Voter/Voting_Confirmation.png) | ![Transaction Receipt](screenshots/Voter/Transaction_receipt.png) |

#### 📊 Admin Control Panel
| Live Admin Dashboard | Election Control |
|---|---|
| ![Admin Dashboard](screenshots/Admin/Admin_Dashboard.png) | ![Election Control](screenshots/Admin/Election_Control.png) |

| Booth Management | Candidate Management | Voter Directory |
|---|---|---|
| ![Booth List](screenshots/Admin/Booth_List.png) | ![Candidate List](screenshots/Admin/Candidate_List.png) | ![Voter List](screenshots/Admin/Voter_List.png) |

#### ⛓️ Audit Trail & Gas Architecture
| Audit Log & Transaction Record | Gas Fee Breakdown |
|---|---|
| ![Transaction Record](screenshots/Transaction_Record.png) | ![Gas Explanation](screenshots/Gas_Explanation.png) |

---

## System Requirements

| Component | Required Version | Purpose & Notes |
|---|---|---|
| **Node.js** | `v18.0.0` or higher | JavaScript runtime for backend API & Vite frontend |
| **npm** | `v9.0.0` or higher | Package manager (bundled with Node.js) |
| **MongoDB** | Atlas (Cloud) or `v6.0+` (Local) | Primary database (Users, Candidates, Booths, Audit Logs) |
| **Redis** | `v6.0` or higher | OTP caching, JWT token blacklisting & rate-limiting (Memurai on Windows) |
| **Ganache** (Optional) | `v7.0+` or `npx ganache` | Local Ethereum blockchain node (`http://127.0.0.1:8545`) |
| **MetaMask** (Optional) | Latest browser extension | Web3 wallet for tracking ETH balances & gas fee deductions |
| **Git** | Any | Repository version control |

---

## Project Structure

```
voting 2.0/
├── backend/                  # Express.js API server
│   ├── config/               # Database & Redis configuration
│   ├── contracts/            # Ethereum contract ABI (for blockchain mode)
│   ├── controllers/          # Route handler logic
│   │   └── admin/            # Admin-specific controllers
│   ├── middleware/           # Auth, rate limiting, audit logging
│   ├── models/               # Mongoose schemas (User, Admin, Booth, etc.)
│   ├── routes/               # Express route definitions
│   │   └── admin/            # Admin-only routes
│   ├── scripts/
│   │   ├── seed.js               # Demo data seeder (10 initial voters, 4 booths, 4 candidates)
│   │   └── addRandomVoters.js    # Adds 5 extra voters assigned to random booths
│   ├── utils/                    # Helpers: JWT, OTP, email + PDF receipts, blockchain
│   ├── .env                      # Environment variables (DO NOT commit)
│   ├── server.js                 # Application entry point
│   └── README.md                 # Backend-specific documentation
│
├── voting-frontend/              # React + Vite frontend
│   ├── src/
│   │   ├── components/           # Reusable UI components
│   │   │   ├── admin/            # Admin dashboard components
│   │   │   ├── login/            # Dual-tab Voter (Aadhaar) & Admin login form
│   │   │   ├── otp/              # OTP input components
│   │   │   ├── shared/           # Shared components (routes, spinners, etc.)
│   │   │   └── voting/           # Candidate card, voting UI
│   │   ├── context/              # React Context (Auth, Socket)
│   │   ├── hooks/                # Custom React hooks
│   │   ├── pages/                # Top-level page components
│   │   │   ├── LoginPage.jsx
│   │   │   ├── OTPVerificationPage.jsx
│   │   │   ├── VotingPage.jsx
│   │   │   ├── ConfirmationPage.jsx
│   │   │   └── AdminDashboard.jsx
│   │   ├── services/             # API client (axios wrapper)
│   │   └── utils/                # Formatting helpers
│   └── .env                      # Frontend environment variables
└── DEMO_VOTER_CREDENTIALS.md     # Quick voter ID + Aadhaar Last-4 demo cheat sheet
```

---

## Getting Started

### 1. Clone / Download

```bash
git clone <your-repo-url> "voting 2.0"
cd "voting 2.0"
```

Or download and extract the ZIP, then navigate into the folder.

---

### 2. Set Up the Backend

```bash
cd backend
npm install
```

Create a `.env` file in the `backend/` directory:

```env
MONGO_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/voting_system
JWT_SECRET=your_long_random_secret_here
JWT_EXPIRY=30m
BCRYPT_ROUNDS=12
PORT=5000

REDIS_URL=redis://localhost:6379

EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_gmail_app_password
EMAIL_FROM="Voting System <your_email@gmail.com>"
# Optional: override receipt delivery address for testing
RECEIPT_OVERRIDE_EMAIL=your_demo_inbox@gmail.com

FRONTEND_URL=http://localhost:5173

# Leave as-is for Mock Mode (no blockchain required)
BLOCKCHAIN_RPC_URL=http://127.0.0.1:8545
CONTRACT_ADDRESS=0x0000000000000000000000000000000000000000
ADMIN_PRIVATE_KEY=0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
VOTE_SALT=your_random_salt_here
```

Seed the database with demo data:

```bash
npm run seed
```

---

### 3. Set Up the Frontend

```bash
cd ../voting-frontend
npm install
```

The frontend's `.env` file should already contain:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

---

### 4. Run Both Servers

Open **two terminal windows**:

**Terminal 1 — Backend:**
```bash
cd "voting 2.0/backend"
npm run dev
```

**Terminal 2 — Frontend:**
```bash
cd "voting 2.0/voting-frontend"
npm run dev
```

Then open your browser at **http://localhost:5173**

---

## Default Credentials (Demo)

> These are created by `npm run seed`. Use them to explore the system immediately.

### Admin & Polling Officer Logins
| Role | ID | Password | Access Scope |
|---|---|---|---|
| **Super Admin** | `ADMIN-001` | `Admin@1234` | Statewide Karnataka Overview & Election Control |
| **Polling Officer** | `OFFICER-BTM` | `Officer@1234` | Booth 1 (St. John Auditorium) Assistant Portal |

### Registered Voter Logins (Passwordless: Voter ID + Aadhaar Last 4)
| Voter ID | Voter Name | EPIC Number | Constituency | Polling Station / Booth | Aadhaar Last 4 |
|---|---|---|---|---|---|
| `VOTER-001` | Ramesh Kumar | `KA/01/172/100001` | BTM Layout (AC-172) | St. John Auditorium, Koramangala | `4829` |
| `VOTER-002` | Ananya Hegde | `KA/01/172/100002` | BTM Layout (AC-172) | St. John Auditorium, Koramangala | `8192` |
| `VOTER-003` | Syed Mustafa | `KA/01/172/100003` | BTM Layout (AC-172) | St. John Auditorium, Koramangala | `1029` |
| `VOTER-004` | Deepak Gowda | `KA/01/172/100004` | BTM Layout (AC-172) | Govt Primary School, Madiwala | `5931` |
| `VOTER-005` | Sunita Rao | `KA/01/172/100005` | BTM Layout (AC-172) | Govt Primary School, Madiwala | `7724` |
| `VOTER-006` | Vijay Prasad | `KA/01/173/100006` | Jayanagar (AC-173) | National College, Jayanagar 7th Block | `3941` |
| `VOTER-007` | Meenakshi Sundaram | `KA/01/173/100007` | Jayanagar (AC-173) | National College, Jayanagar 7th Block | `9012` |
| `VOTER-008` | Rahul Dravid | `KA/01/173/100008` | Jayanagar (AC-173) | National College, Jayanagar 7th Block | `1984` |
| `VOTER-009` | Kavya Rao | `KA/01/174/100009` | C.V. Raman Nagar (AC-174) | HAL Public School, Indiranagar | `6120` |
| `VOTER-010` | Mohammed Zameer | `KA/01/174/100010` | C.V. Raman Nagar (AC-174) | HAL Public School, Indiranagar | `4489` |

> For the full 15-voter cheat sheet (including `VOTER-011`–`VOTER-015` and ready-to-vote vs already-voted status), see **[DEMO_VOTER_CREDENTIALS.md](./DEMO_VOTER_CREDENTIALS.md)**.
>
> **About OTPs:** The 6-digit 2FA OTP is **always printed directly to your backend terminal** for fast & easy development access!

---

## User Flows

### Voter Flow

```
1. Go to http://localhost:5173 (Voter (Aadhaar) tab is selected by default)
2. Enter your Voter ID and Last 4 Digits of Aadhaar → click Verify & Send OTP
   (If you already voted, an immediate "Vote Already Cast" popup blocks re-entry)
3. Check your backend terminal for the OTP (or your email inbox)
4. Enter the 6-digit OTP → click Verify OTP
5. Select your candidate from the ballot and confirm in the modal
6. View your Confirmation receipt with QR code & txHash (PDF receipt is emailed automatically)
7. Pressing Browser Back or waiting 60s logs out and redirects safely to /login
```

### Admin Flow

```
1. Go to http://localhost:5173 → switch to the "Admin / Officer" tab
2. Enter Admin ID: ADMIN-001 and Password: Admin@1234 → click Admin Login
3. Check the backend terminal for the OTP
4. Enter the OTP → you are redirected to the Admin Dashboard
5. Watch live Overview metrics, per-candidate bar chart, and 1-row-per-booth breakdown
6. Use "Election Control" to Open / Close the election (adding/deleting voters & candidates is locked while open)
7. Use "Voters" to unlock locked accounts or manage roll entries before election opens
```

---

## Tech Stack

### Frontend
| Technology | Purpose |
|---|---|
| **React 18** | Declarative component-based UI framework |
| **Vite 5** | Build tool & high-performance dev server |
| **React Router v6** | Client-side page navigation & protected route guards |
| **Tailwind CSS v3.4** | Modern utility-first CSS styling & responsive layout |
| **Recharts** | Interactive real-time election result bar charts |
| **React QR Code** | Dynamic QR code generator for vote confirmation receipts |
| **Axios** | HTTP client for REST API communication |
| **Socket.io Client** | Real-time WebSocket connection for live election statistics |
| **Lucide React** | Modern iconography library |
| **React Hot Toast** | Interactive toast notification system |

### Backend
| Technology | Purpose |
|---|---|
| **Express.js** | Fast, unopinionated REST API web framework |
| **MongoDB + Mongoose** | Document database & ODM schema modeling |
| **Redis (ioredis)** | High-speed cache for OTPs, JWT blacklist & rate limiting (with in-memory fallback) |
| **Solidity (v0.8.20)** | Smart contract source language for `VotingSystem.sol` |
| **solc (v0.8.37)** | Native Solidity compiler module |
| **ethers.js (v6)** | Ethereum Web3 provider & contract transaction provider |
| **Ganache** | Local Ethereum development blockchain node |
| **MetaMask** | Browser Web3 wallet for tracking local gas & balances |
| **Socket.io** | Server-side WebSocket engine for live broadcasts |
| **Nodemailer** | SMTP email engine for sending 2FA OTP codes & digital vote receipts |
| **PDFKit + QRCode** | Generates official downloadable/emailed PDF receipts with embedded QR codes |
| **bcryptjs** | Password hashing algorithm (12 salt rounds) for Administrator accounts |
| **jsonwebtoken** | Secure JWT authentication token generator & verifier |
| **helmet** | HTTP header security suite |
| **express-rate-limit** | Endpoint rate limiting protection |
| **express-validator** | Request payload validation & sanitization |

---

## ⛓️ Ethereum Blockchain Setup (Ganache & MetaMask)

The system seamlessly runs in **Live Blockchain Mode** using a local Ganache Ethereum network and `VotingSystem.sol` smart contract.

### 1. Start Local Ganache Node
In a dedicated terminal window, run:
```bash
npx ganache
```
This spins up a local Ethereum network listening on `http://127.0.0.1:8545` (Chain ID: `1337`) with 10 pre-funded test accounts (1,000 ETH each).

### 2. Deploy Smart Contract to Ganache
In your `backend` directory, run:
```bash
node scripts/deployContract.js
# Or: npm run deploy:contract
```
This script will:
* Compile `backend/contracts/VotingSystem.sol`.
* Deploy the contract to your local Ganache blockchain.
* Automatically write the deployed `CONTRACT_ADDRESS` and `ADMIN_PRIVATE_KEY` directly into `backend/.env`.

### 3. Connect MetaMask (Optional Visual Verification)
To view account balances and gas fee deductions in browser:
1. Open **MetaMask** in Edge/Chrome.
2. Add a custom network:
   * **Network Name:** `Ganache Local`
   * **RPC URL:** `http://127.0.0.1:8545`
   * **Chain ID:** `1337`
   * **Currency Symbol:** `ETH`
3. Click **Import Account** and paste Account 0 private key from `backend/.env`.
4. Switch network view to **`Ganache Local`** to see your **~999.99 ETH** balance update live with each cast vote!

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        Browser (React)                          │
│  LoginPage → OTPPage → VotingPage → Confirmation               │
│                    AdminDashboard                               │
└────────────────────────┬────────────────────────────────────────┘
                         │ HTTP (REST) + WebSocket (Socket.io)
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Express.js API Server                         │
│                                                                 │
│  ┌──────────────┐  ┌────────────────┐  ┌──────────────────┐   │
│  │ Auth Routes  │  │  Vote Routes   │  │  Admin Routes    │   │
│  │ /api/auth    │  │  /api/vote     │  │  /api/admin/*    │   │
│  └──────┬───────┘  └───────┬────────┘  └────────┬─────────┘   │
│         │                  │                      │             │
│  ┌──────▼──────────────────▼──────────────────────▼──────────┐ │
│  │              Middleware Layer                              │ │
│  │  authMiddleware │ adminMiddleware │ rateLimiter │ helmet   │ │
│  └──────┬──────────────────┬──────────────────────┬──────────┘ │
│         │                  │                      │             │
│  ┌──────▼──────┐   ┌───────▼───────┐   ┌─────────▼──────────┐ │
│  │   MongoDB   │   │     Redis     │   │ Blockchain Service  │ │
│  │  (Mongoose) │   │  (OTP/JWT BL) │   │ (Mock or Ethereum)  │ │
│  └─────────────┘   └───────────────┘   └────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

---

## Environment Variables Reference

See the full reference in [backend/README.md](./backend/README.md#environment-variables).

---

## Detailed Documentation

- 📖 **[Backend README](./backend/README.md)** — Full API reference, architecture, security features, and troubleshooting guide
- 🪪 **[Demo Voter Credentials](./DEMO_VOTER_CREDENTIALS.md)** — Quick cheat sheet of all 15 voters (Voter ID + Aadhaar Last 4) and Admin logins
