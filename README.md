# Enterprise AI Document Assistant

A minimal MVP for an enterprise AI assistant that allows users to connect Google Drive, index documents, and ask natural language questions using RAG (Retrieval Augmented Generation).

## Features

- 🔐 **Google Drive OAuth** - Secure connection to Google Drive
- 📄 **Document Indexing** - Support for PDFs and Google Docs
- 🤖 **RAG-powered Chat** - Natural language document search
- 🔒 **Per-user Data Isolation** - Enterprise-grade security
- 🚀 **Self-hosted** - Complete control over your data

## Tech Stack

- **Frontend**: React + TypeScript
- **Backend**: Node.js + Express
- **Database**: PostgreSQL
- **Vector DB**: Qdrant
- **LLM**: Ollama (llama3.2)
- **Embeddings**: Xenova Transformers (all-MiniLM-L6-v2)
- **Monorepo**: Turborepo

## Quick Start

### Prerequisites

- Node.js 18+
- Docker & Docker Compose
- Google Cloud Project (for OAuth)

### 1. Clone and Install

\`\`\`bash
cd "Prompt Chat"
npm install
\`\`\`

### 2. Start Infrastructure

\`\`\`bash
# Start PostgreSQL, Redis, Qdrant, and Ollama
docker-compose up -d

# Wait for services to be healthy
docker-compose ps

# Pull Ollama model
docker exec -it ai-assistant-ollama ollama pull llama3.2
\`\`\`

### 3. Configure Environment

\`\`\`bash
# Copy example env file
cp apps/backend/.env.example apps/backend/.env

# Edit apps/backend/.env and add:
# - GOOGLE_CLIENT_ID
# - GOOGLE_CLIENT_SECRET
# - SESSION_SECRET (generate random string)
\`\`\`

### 4. Run Migrations

\`\`\`bash
cd apps/backend
npm run db:migrate
\`\`\`

### 5. Start Development

\`\`\`bash
# From root directory
npm run dev
\`\`\`

This will start:
- Backend API on http://localhost:3001
- Frontend on http://localhost:3000

## Google OAuth Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project
3. Enable Google Drive API
4. Create OAuth 2.0 credentials
5. Add authorized redirect URI: \`http://localhost:3001/api/auth/google/callback\`
6. Copy Client ID and Client Secret to \`.env\`

## Project Structure

\`\`\`
├── apps/
│   ├── backend/          # Express API server
│   │   ├── src/
│   │   │   ├── routes/   # API routes
│   │   │   ├── services/ # Business logic
│   │   │   ├── db/       # Database connection & migrations
│   │   │   ├── middleware/ # Express middleware
│   │   │   └── utils/    # Utilities
│   │   └── package.json
│   └── web/              # React frontend
│       └── package.json
├── packages/
│   ├── database/         # Shared database utilities
│   └── shared/           # Shared types and utilities
├── docker-compose.yml    # Infrastructure services
├── turbo.json           # Turborepo configuration
└── package.json         # Root package.json

\`\`\`

## API Endpoints

### Authentication
- \`GET /api/auth/google\` - Initiate OAuth
- \`GET /api/auth/google/callback\` - OAuth callback
- \`GET /api/auth/me\` - Get current user
- \`POST /api/auth/logout\` - Logout

### Connectors
- \`GET /api/connectors\` - List connectors
- \`POST /api/connectors/google-drive\` - Connect Google Drive
- \`GET /api/connectors/:id/status\` - Get sync status
- \`POST /api/connectors/:id/sync\` - Trigger manual sync
- \`DELETE /api/connectors/:id\` - Disconnect

### Documents
- \`GET /api/documents\` - List indexed documents
- \`GET /api/documents/:id\` - Get document details
- \`DELETE /api/documents/:id\` - Remove from index
- \`GET /api/documents/stats\` - Get statistics

### Chat
- \`GET /api/chat/sessions\` - List chat sessions
- \`POST /api/chat/sessions\` - Create new session
- \`GET /api/chat/sessions/:id\` - Get session with messages
- \`POST /api/chat/sessions/:id/messages\` - Send message
- \`DELETE /api/chat/sessions/:id\` - Delete session

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for detailed architecture documentation.

## MVP Limitations

- Maximum 100 documents per user
- Maximum 10 MB per document
- Google Drive only (read-only)
- 20 queries per minute rate limit

## Development

\`\`\`bash
# Run all apps in dev mode
npm run dev

# Build all apps
npm run build

# Run linting
npm run lint

# Clean all build artifacts
npm run clean
\`\`\`

## Troubleshooting

### Ollama not responding
\`\`\`bash
docker exec -it ai-assistant-ollama ollama list
docker exec -it ai-assistant-ollama ollama pull llama3.2
\`\`\`

### Database connection issues
\`\`\`bash
docker-compose logs postgres
docker-compose restart postgres
\`\`\`

### Qdrant issues
\`\`\`bash
docker-compose logs qdrant
docker-compose restart qdrant
\`\`\`

## License

MIT

## Support

For issues and questions, please open a GitHub issue.
