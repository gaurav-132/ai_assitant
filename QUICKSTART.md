# 🚀 Quick Start Guide

## Prerequisites Checklist

Before you begin, ensure you have:

- ✅ Node.js 18+ installed
- ✅ Docker Desktop installed and running
- ✅ Google Cloud Project created
- ✅ Git installed (optional)

## Step-by-Step Setup

### 1. Install Dependencies

```bash
# From the project root
npm install
```

This will install all dependencies for the monorepo using npm workspaces.

### 2. Start Infrastructure Services

```bash
# Start PostgreSQL, Redis, Qdrant, and Ollama
docker-compose up -d

# Verify all services are running
docker-compose ps

# All services should show "Up" status
```

### 3. Pull Ollama Model

```bash
# Pull the LLM model (this may take a few minutes)
docker exec -it ai-assistant-ollama ollama pull llama3.2

# Verify the model is installed
docker exec -it ai-assistant-ollama ollama list
```

### 4. Configure Google OAuth

#### Create OAuth Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Navigate to **APIs & Services** → **Credentials**
4. Click **Create Credentials** → **OAuth 2.0 Client ID**
5. Configure consent screen if prompted
6. Application type: **Web application**
7. Add authorized redirect URI:
   ```
   http://localhost:3001/api/auth/google/callback
   ```
8. Copy the **Client ID** and **Client Secret**

#### Enable Required APIs

1. Go to **APIs & Services** → **Library**
2. Search and enable:
   - Google Drive API
   - Google Docs API

### 5. Configure Environment Variables

```bash
# Copy the example env file
cp apps/backend/.env.example apps/backend/.env

# Edit the .env file
# On Windows: notepad apps/backend/.env
# On Mac/Linux: nano apps/backend/.env
```

**Required changes:**

```env
# Replace with your Google OAuth credentials
GOOGLE_CLIENT_ID=your_actual_client_id_here
GOOGLE_CLIENT_SECRET=your_actual_client_secret_here

# Generate a random session secret
SESSION_SECRET=your_random_secret_here

# Generate encryption key (run this command):
# node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
ENCRYPTION_KEY=your_generated_encryption_key_here
```

### 6. Run Database Migrations

```bash
cd apps/backend
npm run db:migrate
cd ../..
```

You should see output like:
```
✓ Migration 001_initial_schema completed
All migrations completed successfully
```

### 7. Start the Application

```bash
# From the project root
npm run dev
```

This will start:
- **Backend API** on http://localhost:3001
- **Frontend** on http://localhost:3000

### 8. Access the Application

1. Open your browser to http://localhost:3000
2. Click **Continue with Google**
3. Authorize the application
4. You'll be redirected to the Connectors page

## Troubleshooting

### Docker Services Not Starting

```bash
# Check Docker is running
docker --version

# View service logs
docker-compose logs postgres
docker-compose logs qdrant
docker-compose logs ollama

# Restart services
docker-compose restart
```

### Ollama Model Issues

```bash
# Check if model is loaded
docker exec -it ai-assistant-ollama ollama list

# If model is missing, pull it again
docker exec -it ai-assistant-ollama ollama pull llama3.2

# Test Ollama directly
curl http://localhost:11434/api/tags
```

### Database Connection Errors

```bash
# Check PostgreSQL is running
docker-compose ps postgres

# View PostgreSQL logs
docker-compose logs postgres

# Connect to database manually
docker exec -it ai-assistant-postgres psql -U admin -d ai_assistant

# Inside psql, check tables
\dt
```

### Port Already in Use

If ports 3000, 3001, 5432, 6333, or 11434 are already in use:

```bash
# Find what's using the port (example for port 3000)
# Windows:
netstat -ano | findstr :3000

# Mac/Linux:
lsof -i :3000

# Kill the process or change ports in docker-compose.yml and .env
```

### Frontend Not Loading

```bash
# Check if backend is running
curl http://localhost:3001/health

# Should return: {"status":"ok",...}

# Check browser console for errors
# Open DevTools (F12) and check Console tab
```

### OAuth Redirect Issues

Common issues:
- ✅ Redirect URI must exactly match in Google Console
- ✅ Use `http://localhost:3001` (not `127.0.0.1`)
- ✅ Ensure GOOGLE_CALLBACK_URL in .env matches

## Verification Checklist

After setup, verify everything works:

- [ ] Docker services are running (`docker-compose ps`)
- [ ] Ollama model is loaded (`docker exec -it ai-assistant-ollama ollama list`)
- [ ] Backend health check works (`curl http://localhost:3001/health`)
- [ ] Frontend loads at http://localhost:3000
- [ ] Can login with Google
- [ ] Can connect Google Drive
- [ ] Documents are being indexed
- [ ] Can ask questions in Chat

## Next Steps

1. **Connect Google Drive**
   - Go to Connectors page
   - Click "Connect Google Drive"
   - Authorize access
   - Wait for initial sync

2. **Index Documents**
   - Documents will automatically start indexing
   - Check status on Connectors page
   - Wait for "indexed" status

3. **Start Chatting**
   - Go to Chat page
   - Ask questions about your documents
   - View source citations

## Development Commands

```bash
# Start all apps in dev mode
npm run dev

# Build all apps
npm run build

# Run linting
npm run lint

# Clean build artifacts
npm run clean

# Run database migrations
npm run db:migrate

# View logs
docker-compose logs -f
```

## Production Deployment

For production deployment:

1. Set `NODE_ENV=production`
2. Use strong random secrets
3. Enable HTTPS
4. Use managed PostgreSQL
5. Use Redis cluster
6. Configure proper CORS origins
7. Set up monitoring and logging
8. Use environment-specific OAuth credentials

## Getting Help

- Check the [ARCHITECTURE.md](./ARCHITECTURE.md) for detailed system design
- Review error logs in `apps/backend/logs/`
- Check Docker logs: `docker-compose logs`
- Open an issue on GitHub

## Common First-Time Setup Issues

### 1. "Cannot find module" errors
```bash
# Delete node_modules and reinstall
rm -rf node_modules apps/*/node_modules
npm install
```

### 2. TypeScript errors in frontend
```bash
cd apps/web
npm install
cd ../..
```

### 3. Database migration fails
```bash
# Drop and recreate database
docker-compose down -v
docker-compose up -d postgres
# Wait 10 seconds
npm run db:migrate
```

### 4. Qdrant collection errors
```bash
# Restart Qdrant
docker-compose restart qdrant
```

## Success! 🎉

If you can:
1. Login with Google ✅
2. Connect Google Drive ✅
3. See documents indexing ✅
4. Ask questions and get answers ✅

You're all set! Start exploring your documents with AI-powered search.
