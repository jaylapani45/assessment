# Quick Start Guide

Get the Frontdesk Voice AI system running in minutes.

## Prerequisites Checklist

- [ ] Node.js 18+ installed (`node --version`)
- [ ] npm 9+ installed (`npm --version`)
- [ ] Git installed (`git --version`)
- [ ] Firebase project created
- [ ] LiveKit account created
- [ ] OpenAI API key obtained

## 5-Minute Setup

### 1. Clone and Install (1 min)

```bash
git clone <repository-url>
cd frontdesk-voice-ai
npm install
```

### 2. Configure Environment (2 min)

```bash
cp .env.example .env
```

Edit `.env` and add your credentials:

```env
# Required for Voice Agent
OPENAI_API_KEY=sk-...
LIVEKIT_API_KEY=API...
LIVEKIT_API_SECRET=secret...
LIVEKIT_URL=wss://your-project.livekit.cloud

# Required for Firebase
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n..."
FIREBASE_CLIENT_EMAIL=firebase-adminsdk@...

# Required for Dashboard (browser-side)
FIREBASE_API_KEY=AIza...
FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
FIREBASE_STORAGE_BUCKET=your-project.appspot.com
FIREBASE_MESSAGING_SENDER_ID=123456789
FIREBASE_APP_ID=1:123456789:web:abc123
```

### 3. Build and Run (2 min)

**Terminal 1 - Voice Agent:**
```bash
cd apps/voice-agent
npm run dev
```

**Terminal 2 - Dashboard:**
```bash
cd apps/dashboard
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to see the supervisor dashboard.

## Getting Your Credentials

### Firebase Setup

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Create a new project (or select existing)
3. Go to **Project Settings** > **Service Accounts**
4. Click **Generate New Private Key**
5. Save the JSON file - you'll need:
   - `project_id` → `FIREBASE_PROJECT_ID`
   - `private_key` → `FIREBASE_PRIVATE_KEY`
   - `client_email` → `FIREBASE_CLIENT_EMAIL`

6. Go to **Project Settings** > **General** for browser credentials:
   - `apiKey` → `FIREBASE_API_KEY`
   - `authDomain` → `FIREBASE_AUTH_DOMAIN`
   - etc.

7. Enable **Firestore Database**:
   - Go to **Build** > **Firestore Database**
   - Click **Create Database**
   - Start in **Test Mode** (remember to add security rules later!)

### LiveKit Setup

1. Go to [LiveKit Cloud](https://cloud.livekit.io/)
2. Sign up / Log in
3. Create a new project
4. Go to **Settings** > **Keys**
5. Copy:
   - API Key → `LIVEKIT_API_KEY`
   - API Secret → `LIVEKIT_API_SECRET`
   - WebSocket URL → `LIVEKIT_URL`

### OpenAI Setup

1. Go to [OpenAI Platform](https://platform.openai.com/)
2. Sign up / Log in
3. Go to **API Keys**
4. Click **Create New Secret Key**
5. Copy the key → `OPENAI_API_KEY`
6. Make sure you have credits in your account

## Testing the System

### 1. Create a Test Help Request

Since LiveKit integration requires more setup, test the workflow manually:

**Option A: Use Firebase Console**
1. Go to Firebase Console > Firestore Database
2. Create a new document in `helpRequests` collection:
   ```json
   {
     "question": "What are your office hours?",
     "status": "pending",
     "priority": "medium",
     "sessionId": "test-session-1",
     "createdAt": <Timestamp>,
     "updatedAt": <Timestamp>
   }
   ```

**Option B: Use the Voice Agent API** (once running):
```typescript
// In a Node.js script or REPL
import { helpRequestService } from './apps/voice-agent/src/services/help-request.service';

await helpRequestService.createHelpRequest({
  question: "What are your office hours?",
  sessionId: "test-session-1",
  priority: "medium"
});
```

### 2. Answer via Dashboard

1. Open [http://localhost:3000](http://localhost:3000)
2. You should see the help request appear
3. Click "Answer This Request"
4. Enter your name and answer
5. Submit

### 3. Verify Learning

Check Firestore Console - a new entry should appear in `knowledgeBase` collection with your answer.

## Common Issues

### Port Already in Use

```bash
# Kill process on port 3000 (dashboard)
npx kill-port 3000

# Kill process on port 3001 (voice agent)
npx kill-port 3001
```

### Firebase Authentication Error

Make sure your `FIREBASE_PRIVATE_KEY` includes `\n` for newlines:
```env
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEvQIBA...\n-----END PRIVATE KEY-----\n"
```

### Module Not Found Error

Build the shared package first:
```bash
cd packages/shared
npm run build
```

### TypeScript Errors

Ensure you're using Node 18+:
```bash
node --version  # Should be v18.0.0 or higher
```

## Next Steps

1. **Read the Documentation**
   - [README.md](./README.md) - Project overview
   - [DESIGN.md](./DESIGN.md) - Architecture details
   - [CONTRIBUTING.md](./CONTRIBUTING.md) - Development guidelines

2. **Explore the Code**
   - Voice Agent: `apps/voice-agent/src/agent/voice-agent.ts`
   - AI Service: `apps/voice-agent/src/services/ai.service.ts`
   - Dashboard: `apps/dashboard/app/page.tsx`

3. **Run Tests**
   ```bash
   npm test
   ```

4. **Try Development**
   - Make changes to the code
   - Tests run automatically
   - Hot reload is enabled

## Development Workflow

```bash
# Format code
npm run format

# Check formatting
npm run format:check

# Lint code
npm run lint

# Run tests
npm test

# Build everything
npm run build
```

## Production Deployment

See [README.md](./README.md#-production-considerations) for production deployment guidelines.

## Getting Help

- Check [existing issues](../../issues)
- Review [documentation](./README.md)
- Create a new issue with:
  - Error message
  - Steps to reproduce
  - Your environment (OS, Node version, etc.)

## What to Expect

When everything is running correctly:

- **Voice Agent Console**: Shows structured JSON logs of operations
- **Dashboard**: Displays pending help requests in real-time
- **Firestore Console**: Shows data being created and updated
- **No Errors**: All services start without errors

Happy coding! 🚀
