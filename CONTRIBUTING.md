# Contributing to vite-plugin-copilot-dev-mcp

Thank you for your interest in contributing to `vite-plugin-copilot-dev-mcp`! This document outlines guidelines and instructions for setting up your development environment, running tests, and submitting contributions.

---

## 🛠️ Development Setup

### Prerequisites

- **Node.js**: >= 18.0.0 (LTS recommended)
- **npm** or **pnpm** / **yarn**
- **Git**

### Installation

1. **Fork and clone the repository**:
   ```bash
   git clone https://github.com/<your-username>/vite-plugin-copilot-dev-mcp.git
   cd vite-plugin-copilot-dev-mcp
   ```

2. **Install root dependencies**:
   ```bash
   npm install
   ```

3. **Install playground dependencies** (for E2E tests and manual verification):
   ```bash
   cd playground
   npm install
   cd ..
   ```

---

## 💻 Development Workflow

### Build and Watch Mode

To continuously compile TypeScript source files to `dist/`:
```bash
npm run dev
```

To build production artifacts:
```bash
npm run build
```

### Running Playground Dev Server

To test changes in a real Vite app with Vue and React:
```bash
cd playground
npm run dev
```

---

## 🧪 Testing

We value high code quality and test coverage. Before submitting a PR, ensure all tests pass:

### Unit Tests
```bash
npm test -- --run
# Or run with code coverage
npm run test:coverage
```

### End-to-End (E2E) Tests
Playwright E2E tests run against the `playground` application:
```bash
# In playground directory
cd playground
npx playwright test
```

### Linting
```bash
npm run lint
# Auto-fix lint issues
npm run lint:fix
```

---

## 📜 Pull Request Guidelines

1. **Branch Naming**:
   - `feat/feature-name` for new capabilities.
   - `fix/bug-description` for bug fixes.
   - `docs/doc-update` for documentation improvements.

2. **Commit Messages**: Follow the [Conventional Commits](https://www.conventionalcommits.org/) specification:
   - `feat: add new MCP tool`
   - `fix: resolve issue in source-map resolver`
   - `test: add unit tests for network interceptor`
   - `docs: update English README`

3. **Checklist**:
   - [ ] All unit tests pass (`npm run test:coverage`).
   - [ ] E2E tests pass in `playground`.
   - [ ] ESLint passes without errors (`npm run lint`).
   - [ ] Updated documentation where applicable.
