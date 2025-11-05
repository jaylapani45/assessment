# Contributing to Frontdesk Voice AI

Thank you for your interest in contributing! This document provides guidelines and instructions for contributing to this project.

## Development Setup

### Prerequisites
- Node.js >= 18.0.0
- npm >= 9.0.0
- Git

### Getting Started

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd frontdesk-voice-ai
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Build shared packages**
   ```bash
   npm run build
   ```

## Development Workflow

### Branching Strategy

We use a feature branch workflow:

1. Create a new branch from `main`
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. Make your changes and commit frequently
   ```bash
   git add .
   git commit -m "feat: add new feature"
   ```

3. Push your branch and create a Pull Request
   ```bash
   git push origin feature/your-feature-name
   ```

### Commit Message Convention

We follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` - New feature
- `fix:` - Bug fix
- `docs:` - Documentation changes
- `style:` - Code style changes (formatting, etc.)
- `refactor:` - Code refactoring
- `test:` - Adding or updating tests
- `chore:` - Maintenance tasks

**Examples:**
```
feat: add voice agent conversation history
fix: resolve memory leak in session management
docs: update API documentation
test: add tests for knowledge base service
```

### Code Quality Standards

#### TypeScript
- Use strict mode (already configured)
- Avoid `any` types - use `unknown` or proper types
- Prefer interfaces for public APIs
- Use type inference where obvious

#### Naming Conventions
- **Files**: kebab-case (e.g., `voice-agent.ts`)
- **Classes**: PascalCase (e.g., `VoiceAgent`)
- **Functions**: camelCase (e.g., `processQuestion`)
- **Constants**: UPPER_SNAKE_CASE (e.g., `MAX_RETRIES`)
- **Interfaces**: PascalCase with descriptive names (e.g., `HelpRequest`)

#### Code Style
- Run Prettier before committing: `npm run format`
- Follow ESLint rules: `npm run lint`
- Keep functions small and focused
- Write self-documenting code with clear variable names
- Add comments for "why", not "what"

### Testing

#### Running Tests
```bash
# Run all tests
npm test

# Run tests for specific package
cd packages/shared && npm test
cd apps/voice-agent && npm test

# Run tests in watch mode
npm test -- --watch

# Generate coverage report
npm test -- --coverage
```

#### Writing Tests
- Write tests for all new features
- Test both happy paths and error cases
- Use descriptive test names
- Follow the AAA pattern: Arrange, Act, Assert

**Example:**
```typescript
describe('VoiceAgent', () => {
  describe('processCustomerInput', () => {
    it('should answer directly when AI has high confidence', async () => {
      // Arrange
      const question = 'What are your hours?';
      const expectedAnswer = '9 AM to 5 PM';

      // Act
      const response = await voiceAgent.processCustomerInput(
        sessionId,
        question
      );

      // Assert
      expect(response).toBe(expectedAnswer);
    });
  });
});
```

### Documentation

#### Code Comments
- Use JSDoc for functions and classes
- Explain complex logic with inline comments
- Keep comments up-to-date with code changes

**Example:**
```typescript
/**
 * Process a customer's question and determine the appropriate response
 * @param question - The customer's question text
 * @param context - Optional conversation context
 * @returns AI reasoning response with confidence score
 */
async processQuestion(
  question: string,
  context?: string
): Promise<AIReasoningResponse> {
  // Implementation
}
```

#### README Updates
- Update README.md when adding new features
- Keep setup instructions accurate
- Document any new environment variables

### Pull Request Process

1. **Before Creating PR**
   - [ ] All tests pass locally
   - [ ] Code is formatted (`npm run format`)
   - [ ] No linting errors (`npm run lint`)
   - [ ] Documentation is updated
   - [ ] Commit messages follow convention

2. **PR Description**
   - Describe what changes were made
   - Explain why the changes were necessary
   - Link to any related issues
   - Include screenshots for UI changes

3. **Code Review**
   - Address reviewer feedback promptly
   - Keep PRs focused and reasonably sized
   - Respond to all comments
   - Request re-review after changes

### Project Structure

```
frontdesk-voice-ai/
├── apps/
│   ├── voice-agent/      # Node.js voice AI service
│   └── dashboard/        # Next.js supervisor dashboard
├── packages/
│   └── shared/           # Shared types and utilities
├── .github/
│   └── workflows/        # CI/CD configuration
├── README.md             # Project overview
├── DESIGN.md             # Architecture documentation
└── CONTRIBUTING.md       # This file
```

### Architecture Guidelines

#### Service Layer
- Keep services focused and single-purpose
- Use dependency injection where appropriate
- Handle errors gracefully
- Log important operations

#### Data Layer
- Validate all data with Zod schemas
- Sanitize user inputs
- Use TypeScript types consistently
- Document data models

#### UI Layer
- Keep components small and focused
- Use semantic HTML
- Ensure accessibility
- Handle loading and error states

### Common Tasks

#### Adding a New Service
1. Create service file in appropriate `services/` directory
2. Implement singleton pattern if stateful
3. Add comprehensive error handling
4. Write unit tests
5. Update documentation

#### Adding a New API Endpoint
1. Define types in `packages/shared`
2. Implement backend logic
3. Add validation
4. Write tests
5. Update API documentation

#### Updating Dependencies
```bash
# Check for updates
npm outdated

# Update specific package
npm update package-name

# Update all packages (carefully)
npm update

# Audit security
npm audit
```

## Getting Help

- Check existing issues and PRs
- Review documentation (README.md, DESIGN.md)
- Ask questions in PR comments
- Create an issue for bugs or feature requests

## Code of Conduct

### Our Standards
- Be respectful and inclusive
- Accept constructive criticism
- Focus on what's best for the project
- Show empathy towards others

### Our Responsibilities
- Maintain code quality
- Review PRs promptly
- Provide helpful feedback
- Keep documentation updated

## License

By contributing, you agree that your contributions will be licensed under the same license as the project.

---

Thank you for contributing to Frontdesk Voice AI! 🚀
