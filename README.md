# Frontdesk Voice AI System

A production-quality Voice AI system using LiveKit that enables intelligent customer support with human supervisor escalation and continuous learning capabilities.

## 🎯 Overview

This system demonstrates enterprise-level software engineering practices through a real-world voice AI application. It consists of three main components:

1. **Voice Agent** - LiveKit-based AI agent that handles customer voice interactions
2. **Supervisor Dashboard** - Next.js web interface for human supervisors to manage escalations
3. **Shared Package** - Common types, utilities, and business logic

## 🏗️ Architecture

```
frontdesk-voice-ai/
├── apps/
│   ├── voice-agent/          # LiveKit voice AI service
│   │   ├── src/
│   │   │   ├── agent/        # Voice agent and LiveKit integration
│   │   │   ├── services/     # Business logic services
│   │   │   └── config/       # Configuration management
│   │   └── package.json
│   │
│   └── dashboard/            # Next.js supervisor dashboard
│       ├── app/              # Next.js app router pages
│       ├── components/       # React components
│       ├── lib/              # Client-side services
│       └── package.json
│
└── packages/
    └── shared/               # Shared types and utilities
        ├── src/
        │   ├── types/        # TypeScript interfaces
        │   ├── constants/    # Application constants
        │   └── utils/        # Shared utilities
        └── package.json
```

### Key Design Decisions

- **Monorepo Structure**: Enables code sharing and consistent tooling across applications
- **Type Safety**: Full TypeScript coverage with strict mode for reliability
- **Separation of Concerns**: Clear boundaries between voice, business logic, and UI layers
- **Real-time Sync**: Firestore for instant updates between agent and dashboard
- **Stateful Conversations**: Maintains context across multiple customer interactions
- **Learning System**: Automatically builds knowledge base from supervisor answers

## 🚀 Getting Started

### Prerequisites

- Node.js >= 18.0.0
- npm >= 9.0.0
- Firebase project with Firestore enabled
- LiveKit account and credentials
- OpenAI API key

### Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd frontdesk-voice-ai
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   ```bash
   cp .env.example .env
   # Edit .env with your credentials
   ```

4. Build shared package:
   ```bash
   npm run build
   ```

### Running the Applications

**Voice Agent:**
```bash
cd apps/voice-agent
npm run dev
```

**Supervisor Dashboard:**
```bash
cd apps/dashboard
npm run dev
```

The dashboard will be available at `http://localhost:3000`

## 🔄 How It Works

### Workflow

1. **Customer Interaction**
   - Customer connects to LiveKit voice room (or simulated via API)
   - Voice is transcribed to text
   - Voice agent processes the question using Bella's Beauty Salon context

2. **AI Decision Making**
   - Agent checks knowledge base for existing answers
   - If no match, uses OpenAI with salon business context
   - Determines confidence level and escalation need

3. **Escalation (if needed)**
   - Creates help request in Firestore
   - Simulates SMS notification to supervisor (visible in console)
   - Informs customer that help is on the way

4. **Supervisor Response**
   - Supervisor views request in dashboard (real-time updates)
   - Provides answer through web interface
   - Answer is saved to Firestore with status tracking

5. **Customer Follow-up**
   - System detects supervisor's answer
   - Simulates SMS notification to customer (visible in console)
   - Updates conversation state

6. **Learning & Timeout**
   - Supervisor's answer automatically added to knowledge base
   - Future similar questions answered automatically
   - Requests older than 30 minutes auto-resolved (checked every 5 minutes)
   - System continuously improves over time

### Voice Agent Flow

```typescript
// Simplified flow
async processCustomerInput(sessionId, text) {
  // 1. Check knowledge base
  const kbResults = await knowledgeBase.search(text);

  if (kbResults.confidence > threshold) {
    return kbResults.answer; // Direct answer
  }

  // 2. Use AI reasoning
  const aiResponse = await ai.processQuestion(text);

  if (aiResponse.canAnswer) {
    return aiResponse.answer; // AI-generated answer
  }

  // 3. Escalate to supervisor
  await helpRequest.create({
    question: text,
    priority: aiResponse.suggestedPriority
  });

  return escalationMessage; // Friendly escalation
}
```

## 🧪 Testing

Run tests for all packages:
```bash
npm test
```

Run tests for specific package:
```bash
cd packages/shared && npm test
cd apps/voice-agent && npm test
```

Generate coverage report:
```bash
npm test -- --coverage
```

## 📝 Development Practices

### Code Quality

- **ESLint**: Enforces consistent code style
- **Prettier**: Automatic code formatting
- **TypeScript**: Strict type checking enabled
- **Jest**: Comprehensive unit and integration tests

### Git Workflow

This project follows professional Git practices:

- **Feature Branches**: All features developed in separate branches
- **Conventional Commits**: Semantic commit messages
- **Pull Requests**: Code review before merging
- **Clean History**: Logical, atomic commits

Example commit history:
```
chore: initialize project structure with monorepo setup
feat: implement voice agent with LiveKit and AI services
feat: implement supervisor dashboard with Next.js
test: add unit tests for core services
docs: create comprehensive documentation
```

### Error Handling

All services implement comprehensive error handling:
- Try-catch blocks for async operations
- Graceful degradation on service failures
- Structured logging for debugging
- User-friendly error messages

## 🔐 Security Considerations

- **Environment Variables**: All secrets in `.env` (never committed)
- **Input Sanitization**: Prevents XSS and injection attacks
- **Firebase Security Rules**: Firestore access control (should be configured)
- **API Key Protection**: Server-side only, never exposed to client
- **HTTPS/WSS**: Encrypted connections for all services

## 📚 Key Technologies

| Technology | Purpose |
|------------|---------|
| LiveKit | Real-time voice communication |
| OpenAI GPT-4 | Question answering and reasoning |
| Firebase/Firestore | Real-time database and sync |
| Next.js 14 | Modern React framework |
| TypeScript | Type-safe development |
| Tailwind CSS | Utility-first styling |
| Turborepo | Monorepo build system |
| Jest | Testing framework |
| Zod | Runtime type validation |

## 🎓 Learning Features

The system implements a continuous learning loop:

1. **Initial State**: Minimal knowledge base with salon information
2. **Escalation**: Unknown questions go to supervisors
3. **Learning**: Supervisor answers automatically added to KB
4. **Improvement**: Future similar questions answered automatically
5. **Usage Tracking**: Frequently used answers get higher confidence
6. **Knowledge Base UI**: View all learned answers at `/knowledge-base`

### Dashboard Features

**Help Requests View** (`/`)
- Real-time pending request updates
- Priority-coded requests (low/medium/high/urgent)
- Answer interface with context
- History tab showing resolved requests
- Stats: pending, in-progress, and total counts

**Knowledge Base View** (`/knowledge-base`)
- View all learned answers
- Usage statistics per entry
- Confidence scores
- Keywords and categories
- Creation and last-used timestamps

### Timeout Handling

Requests follow a complete lifecycle:
- **Pending** → Supervisor notified
- **In Progress** → Supervisor working on it
- **Answered** → Supervisor provided answer
- **Resolved** → Auto-resolved after 30 minutes or manually closed

Automated timeout checker runs every 5 minutes to mark stale requests.

## 📊 Monitoring & Logging

Structured JSON logging throughout:
```typescript
logger.info('Processing customer question', {
  sessionId,
  questionLength: text.length,
  timestamp: new Date()
});
```

Logs include:
- Timestamps and log levels
- Context (service, function)
- Structured metadata
- Error stack traces

## 💬 Simulated Notifications

During operation, the system outputs clearly visible console notifications to demonstrate the workflow:

1. **📱 Supervisor Notification** - When a question is escalated
   - Shows priority, question, and session ID
   - Simulates SMS to supervisor

2. **💬 Customer Notification** - When supervisor provides an answer
   - Shows the answer and who provided it
   - Simulates SMS follow-up to customer

3. **🧠 Knowledge Base Update** - When learning occurs
   - Shows new entry details
   - Displays confidence score

These make the human-in-the-loop workflow visible during demos without requiring actual SMS/Twilio integration.

## 🏢 Business Context

The AI is configured as a receptionist for **Bella's Beauty Salon**:

**Business Details:**
- Hours: Monday-Saturday 9 AM - 7 PM (Closed Sunday)
- Location: 123 Main Street, Downtown
- Phone: (555) 123-4567
- Online: bella-salon.com

**Services:**
- Haircuts (Women $50, Men $35)
- Hair Coloring ($100-$150)
- Nails (Manicure $30, Gel $50)
- Spa (Facial $75, Pedicure $40)

The AI can answer questions about hours, pricing, services, and bookings. Questions it can't confidently answer escalate to supervisors.

## 🚢 Production Considerations

For production deployment, consider:

1. **Scaling**: Use Firestore sharding for high traffic
2. **Caching**: Implement Redis for knowledge base queries
3. **Rate Limiting**: Protect OpenAI API from abuse
4. **Monitoring**: Add APM (e.g., DataDog, New Relic)
5. **CI/CD**: GitHub Actions for automated testing and deployment
6. **Vector Search**: Replace keyword matching with embeddings
7. **Authentication**: Add supervisor authentication
8. **Analytics**: Track metrics (response time, escalation rate, etc.)

## 📄 License

This project is created as a coding assessment for Frontdesk.

## 🤝 Contributing

This is an assessment project, but the code demonstrates:
- Clean architecture principles
- SOLID design patterns
- Comprehensive documentation
- Professional Git workflow
- Production-ready error handling
- Extensive type safety
- Test coverage

---

**Built with care and attention to engineering excellence**
