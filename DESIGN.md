# Design Document: Frontdesk Voice AI System

## Executive Summary

This document outlines the architectural decisions, trade-offs, and implementation details for the Frontdesk Voice AI system. The system enables intelligent voice-based customer support with human escalation and continuous learning capabilities.

## Design Goals

### Primary Goals
1. **Reliability**: System must handle errors gracefully and never leave customers hanging
2. **Scalability**: Architecture should support growth from prototype to production
3. **Maintainability**: Code must be readable, modular, and well-documented
4. **Learning**: System should improve over time through supervisor interactions

### Non-Goals
- Real-time speech synthesis (text-to-speech) - out of scope for MVP
- Multi-language support - can be added later
- Customer authentication - simplified for assessment
- Vector embeddings - using simple keyword matching for now

## Architecture Overview

### System Components

```
┌─────────────┐         ┌──────────────┐         ┌─────────────┐
│  Customer   │◄────────┤ Voice Agent  │────────►│  Firestore  │
│  (LiveKit)  │  Voice  │  (Node.js)   │  Data   │  Database   │
└─────────────┘         └──────────────┘         └─────────────┘
                               │                         │
                               │                         │
                               ▼                         ▼
                        ┌──────────────┐         ┌─────────────┐
                        │   OpenAI     │         │ Supervisor  │
                        │     API      │         │  Dashboard  │
                        └──────────────┘         │  (Next.js)  │
                                                  └─────────────┘
```

### Data Flow

1. **Question Processing**
   ```
   Customer Speech → LiveKit → Transcription → Voice Agent
                                                    ↓
                                            Knowledge Base Check
                                                    ↓
                                              AI Reasoning
                                                    ↓
                                        Direct Answer OR Escalation
   ```

2. **Escalation Flow**
   ```
   Voice Agent → Create Help Request → Firestore
                                          ↓
                                    Real-time Sync
                                          ↓
                                  Supervisor Dashboard
                                          ↓
                                  Supervisor Answers
                                          ↓
                                    Update Firestore
                                          ↓
                                  Knowledge Base Update
   ```

## Key Design Decisions

### 1. Monorepo Structure

**Decision**: Use a monorepo with Turborepo

**Rationale**:
- **Code Sharing**: Shared types ensure consistency between voice agent and dashboard
- **Atomic Changes**: Update types, agent, and dashboard in single commit
- **Build Optimization**: Turborepo caching speeds up builds
- **Developer Experience**: Single npm install, unified tooling

**Trade-offs**:
- More complex initial setup
- Larger repository size
- Worth it for type safety and maintainability

### 2. Firebase/Firestore for Real-time Sync

**Decision**: Use Firestore instead of traditional REST API + polling

**Rationale**:
- **Real-time Updates**: Supervisor sees new requests instantly
- **Offline Support**: Built-in offline capabilities
- **Scalability**: Managed service, no infrastructure management
- **Simple Integration**: Official SDKs for Node.js and browser

**Trade-offs**:
- Vendor lock-in to Firebase
- Less control over data structure
- Cost at scale (but manageable)
- Worth it for rapid development and reliability

**Alternative Considered**: WebSocket server
- Would require custom implementation
- More code to maintain
- No offline support out of the box

### 3. Conversation State Management

**Decision**: In-memory Map with session-based storage

**Rationale**:
- **Fast Access**: No database roundtrips during conversation
- **Simple Implementation**: JavaScript Map is straightforward
- **Session Isolation**: Each conversation is independent

**Trade-offs**:
- State lost on restart (acceptable for MVP)
- Not distributed across multiple instances
- For production: would use Redis or similar

**Current Implementation**:
```typescript
private conversations = new Map<string, ConversationState>();
```

**Production Migration Path**:
```typescript
// Replace with Redis
await redis.set(`session:${id}`, JSON.stringify(state));
```

### 4. Knowledge Base Search Strategy

**Decision**: Simple keyword matching for MVP

**Rationale**:
- **Fast to Implement**: No ML model training required
- **Transparent**: Easy to debug why matches occur
- **Good Enough**: Works for initial learning phase
- **Upgrade Path**: Clear path to embeddings later

**Current Algorithm**:
1. Extract keywords (remove stop words)
2. Match against KB entry keywords
3. Calculate match score
4. Return top matches above threshold

**Future Enhancement**:
```typescript
// Upgrade to vector embeddings
const embedding = await openai.embeddings.create({
  model: "text-embedding-3-small",
  input: question
});

// Use vector database (Pinecone, Weaviate, etc.)
const matches = await vectorDB.query(embedding);
```

### 5. AI Reasoning with Structured Output

**Decision**: Use structured prompt with parsing instead of function calling

**Rationale**:
- **Reliability**: Explicit format is more predictable
- **Debugging**: Easy to see exactly what AI returned
- **Control**: We parse and validate the response
- **Cost**: Standard completions cheaper than function calling

**Prompt Structure**:
```
System: You are a helpful agent...
Response format:
CONFIDENCE: [0-100]
CAN_ANSWER: [yes/no]
ANSWER: [answer or "ESCALATE"]
PRIORITY: [low/medium/high/urgent]
REASONING: [explanation]
```

**Alternative Considered**: OpenAI Function Calling
- More reliable structured output
- Slightly higher cost
- Would be preferred for production

### 6. Error Handling Strategy

**Decision**: Escalate on error, never fail silently

**Rationale**:
- **Customer Experience**: Better to escalate than give wrong answer
- **Safety**: Failing open is better than failing closed
- **Debugging**: Errors logged for investigation

**Example**:
```typescript
try {
  return await aiService.processQuestion(question);
} catch (error) {
  logger.error('AI service error', error);
  // Fallback: escalate rather than crash
  return {
    needsEscalation: true,
    reasoning: 'AI service error - escalating to supervisor'
  };
}
```

### 7. TypeScript Strict Mode

**Decision**: Enable all strict TypeScript checks

**Rationale**:
- **Catch Bugs Early**: Many runtime errors become compile-time errors
- **Better IDE Support**: More accurate autocomplete and hints
- **Documentation**: Types serve as inline documentation
- **Refactoring Safety**: Changes break compilation if incompatible

**Configuration**:
```json
{
  "strict": true,
  "noImplicitAny": true,
  "strictNullChecks": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true,
  "noImplicitReturns": true
}
```

### 8. Logging Strategy

**Decision**: Structured JSON logging with context

**Rationale**:
- **Searchable**: Easy to query logs by field
- **Contextual**: Each log includes relevant metadata
- **Consistent**: Uniform format across all services
- **Production-Ready**: Can pipe to logging service (DataDog, etc.)

**Implementation**:
```typescript
logger.info('Processing question', {
  sessionId,
  customerId,
  questionLength: text.length,
  timestamp: new Date().toISOString()
});
```

**Benefits**:
- Find all logs for a session: `filter sessionId=X`
- Track performance: `calculate avg(processingTime)`
- Monitor errors: `count where level=error`

## Data Models

### Core Entities

**HelpRequest**
```typescript
{
  id: string;
  question: string;          // Customer's question
  context?: string;          // Conversation context
  status: HelpRequestStatus; // pending | in_progress | answered
  priority: Priority;        // low | medium | high | urgent
  sessionId: string;         // Link to conversation
  answer?: string;           // Supervisor's answer
  answeredBy?: string;       // Supervisor name
  createdAt: Date;
  updatedAt: Date;
  answeredAt?: Date;
}
```

**KnowledgeBaseEntry**
```typescript
{
  id: string;
  question: string;          // Template question
  answer: string;            // Standard answer
  keywords: string[];        // For matching
  confidence: number;        // 0-1 confidence score
  usageCount: number;        // Times used
  sourceHelpRequestId?: string; // Original request
  createdAt: Date;
  updatedAt: Date;
  lastUsedAt?: Date;
}
```

### Relationships

```
HelpRequest ──(1:1)──> KnowledgeBaseEntry
    (source)              (learned answer)

ConversationSession ──(1:many)──> HelpRequest
    (customer call)           (escalated questions)
```

## Scalability Considerations

### Current Limitations
1. **In-Memory State**: Lost on restart, not distributed
2. **Keyword Search**: O(n) for each query
3. **No Caching**: Firestore queries every time
4. **Single Instance**: No load balancing

### Production Upgrades

**State Management**
```typescript
// Current: In-memory
private conversations = new Map<string, ConversationState>();

// Production: Redis
await redis.setex(`session:${id}`, 3600, JSON.stringify(state));
```

**Knowledge Base Search**
```typescript
// Current: Sequential keyword matching
const matches = await searchAll(query);

// Production: Vector database
const embedding = await getEmbedding(query);
const matches = await vectorDB.search(embedding);
```

**Caching Layer**
```typescript
// Add Redis cache for frequently asked questions
const cached = await redis.get(`kb:${questionHash}`);
if (cached) return JSON.parse(cached);
```

**Load Balancing**
```
          Load Balancer
               |
      ┌────────┼────────┐
      ▼        ▼        ▼
   Agent-1  Agent-2  Agent-3
      │        │        │
      └────────┼────────┘
               ▼
           Firestore
```

## Security Considerations

### Implemented
- ✅ Environment variable configuration
- ✅ Input sanitization (XSS prevention)
- ✅ Type validation with Zod
- ✅ No secrets in code
- ✅ HTTPS/WSS for all connections

### Production Requirements
- 🔄 Firebase Security Rules
- 🔄 Supervisor authentication
- 🔄 Rate limiting on API endpoints
- 🔄 Request signing for LiveKit
- 🔄 Audit logging
- 🔄 PII handling compliance

## Testing Strategy

### Unit Tests
- Service layer logic (AI, KB, Help Requests)
- Utility functions (validation, sanitization)
- Type validation schemas

### Integration Tests
- Voice agent workflow
- Knowledge base search and learning
- Help request escalation flow

### E2E Tests (Future)
- Full customer → supervisor → learning workflow
- LiveKit integration
- Dashboard interaction

### Current Coverage
- ✅ Validation utilities
- ✅ Voice agent core logic
- ✅ AI service reasoning
- 🔄 Firebase services (mocked)
- 🔄 Dashboard components

## Future Enhancements

### Phase 2 Features
1. **Vector Embeddings**: Replace keyword matching
2. **TTS Integration**: Actual voice responses
3. **Multi-language**: Support multiple languages
4. **Analytics Dashboard**: Track metrics and insights
5. **A/B Testing**: Test different AI prompts

### Phase 3 Features
1. **Customer Authentication**: Personalized responses
2. **Custom Training**: Fine-tune on company data
3. **Voice Recognition**: Identify returning customers
4. **Sentiment Analysis**: Detect frustration/urgency
5. **Automated Resolution**: Close simple requests automatically

## Lessons Learned

### What Worked Well
- **Type Safety**: Caught many bugs at compile time
- **Monorepo**: Seamless sharing of types
- **Real-time Sync**: Firestore made this trivial
- **Structured Logging**: Easy debugging

### What Could Be Better
- **LiveKit Integration**: More complex than expected (out of scope for MVP)
- **Test Coverage**: Could be more comprehensive
- **State Management**: In-memory is limiting
- **Documentation**: Could add more inline comments

### If Starting Over
1. Consider Supabase over Firebase for better PostgreSQL support
2. Use OpenAI function calling from the start
3. Implement Redis from day one
4. Add more granular error types
5. Use a proper state machine for conversation flow

## Conclusion

This system demonstrates production-quality engineering practices while remaining pragmatic about MVP scope. The architecture is designed for incremental enhancement, with clear upgrade paths for each component.

The focus on type safety, error handling, real-time sync, and learning capabilities creates a solid foundation for a scalable voice AI system. While there are known limitations (in-memory state, keyword search), these are well-documented with clear paths to production-grade solutions.

The codebase prioritizes:
- **Readability** over cleverness
- **Reliability** over features
- **Maintainability** over performance (where acceptable)
- **Type safety** over flexibility

These choices reflect the goal of building not just working software, but software that other engineers can understand, modify, and trust.

---

**Document Version**: 1.0
**Last Updated**: 2025-11-05
**Author**: Engineering Team
