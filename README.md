# EDI - NextGen Education

NextGen Education is an interactive engineering and electronics learning platform featuring laboratory experiments, electronic component blueprints, capstone hardware projects, lecture videos, theory lessons, engineering calculators, an AI study assistant, server-graded quizzes, and cloud-synchronized student progress tracking backed by Firebase.

## Implemented Features

- **Authentication & Role Enforcement**:
  - Firebase Authentication (Email/Password registration, sign-in, password reset) with owner-scoped `/users/{uid}` profiles.
  - Exclusive administrator authorization via Firebase custom claims (`admin: true`) enforced across Cloud Functions, Firestore Security Rules, and `AuthContext.jsx`.
  - Offline Demo Mode (`student` role only) isolated from cloud writes and administrator routes.
- **Educational Content Hubs**:
  - Interactive Component Hub, Experiment Lab, Project Lab, Video Hub, Learning Hub, Resource Hub, Experts Hub, and Engineering Calculators.
  - Admin Management Console (`adminSaveContent` and `adminDeleteContent` callable Cloud Functions) with strict schema validation.
- **Secure Quiz System (Phase 4)**:
  - Student-visible quizzes (`quizzes/{quizId}`) stripped of `correctIndex` and `explanation`.
  - Server-only private answer keys (`quizAnswerKeys/{quizId}`, client access denied via Firestore rules).
  - Authenticated server-side grading via `submitQuizAnswers` Cloud Function with Firestore transaction duplicate-attempt protection (`quizResults/{uid}_{attemptId}`).
  - Clear UI distinction between `Server-Verified` results and `Demo Mode` (unverified) simulations.
- **Progress Tracking, Bookmarks & Dashboard (Phase 5)**:
  - Clean empty initial progress for newly registered Firebase users; sample progress reserved exclusively for Offline Demo Mode.
  - Cloud-synced progress (`progress/{uid}`) with localStorage caching and server-only protection for `quizResults` and `quizActivity`.
  - Bookmarking across all 7 content types (`component`, `experiment`, `project`, `video`, `lesson`, `quiz`, `resource`) with `savedAt` timestamps, backward compatibility for legacy bookmarks, and type filters in `SavedContent`.
  - Dashboard metrics with dynamic content totals, completion percentage bars (including Completed Lessons), and full multi-attempt quiz history.

## Technology Stack

- **Frontend**: React 19, Vite 8, React Router 7, Lucide Icons, Firebase Web SDK 12
- **Backend**: Firebase Cloud Functions v2 (Node.js 22 target), Firebase Admin SDK 13
- **Database & Security**: Cloud Firestore, Firebase Authentication, Firebase Storage, Firestore Security Rules
- **Testing & Linting**: Node.js built-in test runner (`node --test`), ESLint (Google config)

## Project Structure

```text
EDI - NextGen Education/
├── Frontend/              # React 19 + Vite application, Firestore/Storage rules, frontend tests
│   ├── src/
│   │   ├── context/       # AuthContext, ProgressContext, progressUtils, ToastContext
│   │   ├── data/          # Fallback educational datasets
│   │   ├── firebase/      # Firebase initialization & DEV emulator bindings
│   │   ├── pages/         # Application pages (Dashboard, QuizDetail, SavedContent, etc.)
│   │   └── services/      # Firestore & callable Cloud Functions service layer
│   └── tests/             # Frontend unit, security-guard, and rules verification tests
├── functions/             # Firebase Cloud Functions backend
│   ├── scripts/           # Emulator-only quiz seeder (seedQuizzesEmulator.js)
│   ├── src/               # Admin claims, content manager, quiz grader, middleware, validators
│   └── tests/             # Backend unit tests & Firebase Emulator integration tests
├── firebase.json          # Firebase Emulators & rules configuration
└── .firebaserc            # Firebase project configuration
```

## Local Development Setup

### Prerequisites
- Node.js (v22 recommended)
- npm
- Java (required by the Firestore Emulator)

### 1. Install Dependencies
```bash
npm --prefix Frontend install
npm --prefix functions install
```

### 2. Start Firebase Emulators
In development (`import.meta.env.DEV`), the frontend automatically connects to the local Firebase Emulators (Auth `9099`, Functions `5001`, Firestore `8080`, Storage `9199`):
```bash
npx firebase emulators:start --only auth,functions,firestore,storage --project nextgen-education-68702
```

### 3. Seed Quizzes into the Local Firestore Emulator
By default, the local emulator seeder loads the **synthetic public practice fixture** (`functions/src/modules/quizzes/serverQuizzesData.sample.json`) so public clones work out of the box without exposing confidential answer keys:
```powershell
$env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
$env:GCLOUD_PROJECT="nextgen-education-68702"
node functions/scripts/seedQuizzesEmulator.js
```

To provision a private assessment dataset locally (kept outside Git via `.gitignore`), pass `QUIZ_SEED_FILE`:
```powershell
$env:QUIZ_SEED_FILE="path/to/private/serverQuizzesData.json"
node functions/scripts/seedQuizzesEmulator.js
```
> **Security Note**: Never commit confidential assessment answer keys (`serverQuizzesData.json`) to a public repository. Any previously published assessment questions/answers should be rotated before high-stakes graded use.

### 4. Start the Frontend Dev Server
```bash
npm --prefix Frontend run dev -- --port 5173 --host
```
Open `http://localhost:5173/` for the app and `http://127.0.0.1:4000/` for the Firebase Emulator UI.

## Running Tests & Build

```bash
# Backend lint & unit tests
npm run lint --prefix functions
npm test --prefix functions

# Frontend unit tests & production build
npm test --prefix Frontend
npm run build --prefix Frontend

# Firebase Emulator integration tests (requires running emulators + seeded quizzes)
# PowerShell:
$env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
$env:FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099"
node --test functions/tests/integration/quizEmulator.integration.test.js
```
