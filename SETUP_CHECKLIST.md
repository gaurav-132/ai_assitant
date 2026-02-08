# ✅ Setup Checklist

## Pre-Installation

- [ ] Node.js 18+ installed (`node --version`)
- [ ] Docker Desktop installed and running
- [ ] At least 5GB free disk space
- [ ] Google Cloud Project created

## Installation Steps

### 1. Install Dependencies
```bash
npm install
```
**Expected**: All packages installed successfully

### 2. Start Docker Services
```bash
docker-compose up -d
```
**Expected**: 4 services running (postgres, redis, qdrant, ollama)

### 3. Verify Services
```bash
docker-compose ps
```
**Expected**: All services show "Up" status

### 4. Pull Ollama Model
```bash
docker exec -it ai-assistant-ollama ollama pull llama3.2
```
**Expected**: Model downloaded successfully

### 5. Configure Environment
```bash
# Copy example file
cp apps/backend/.env.example apps/backend/.env

# Edit and add your Google OAuth credentials
# GOOGLE_CLIENT_ID=...
# GOOGLE_CLIENT_SECRET=...
```

### 6. Run Migrations
```bash
cd apps/backend
npm run db:migrate
cd ../..
```
**Expected**: "All migrations completed successfully"

### 7. Start Development
```bash
npm run dev
```
**Expected**: 
- Backend running on http://localhost:3001
- Frontend running on http://localhost:3000

## Verification

- [ ] Can access http://localhost:3000
- [ ] Can click "Continue with Google"
- [ ] OAuth redirects work
- [ ] Can see Connectors page after login
- [ ] Can connect Google Drive
- [ ] Documents start indexing
- [ ] Can navigate to Chat page
- [ ] Can ask questions and get responses

## Troubleshooting

### Disk Space Error
```bash
# Check available space
df -h  # Mac/Linux
Get-PSDrive C | Select-Object Used,Free  # Windows

# Clean up Docker
docker system prune -a
```

### Port Conflicts
```bash
# Check what's using ports
netstat -ano | findstr :3000  # Windows
lsof -i :3000  # Mac/Linux
```

### Services Not Starting
```bash
# Restart all services
docker-compose down
docker-compose up -d

# Check logs
docker-compose logs
```

## Success Indicators

✅ All Docker services running
✅ Ollama model loaded
✅ Database migrations complete
✅ Backend health check passes
✅ Frontend loads
✅ Can login with Google
✅ Can connect Google Drive
✅ Documents indexing
✅ Chat responses working

## Next Steps After Setup

1. **Index Documents**: Connect Google Drive and wait for indexing
2. **Test Chat**: Ask questions about your documents
3. **Review Architecture**: Read ARCHITECTURE.md for details
4. **Customize**: Modify prompts, add features, etc.

## Common Issues

| Issue | Solution |
|-------|----------|
| npm install fails | Clear npm cache: `npm cache clean --force` |
| Docker won't start | Restart Docker Desktop |
| Port already in use | Change ports in docker-compose.yml |
| OAuth fails | Check redirect URI in Google Console |
| No documents found | Trigger manual sync on Connectors page |
| Chat not responding | Check Ollama is running and model is loaded |

## Support

- 📖 Read [QUICKSTART.md](./QUICKSTART.md) for detailed setup
- 🏗️ Read [ARCHITECTURE.md](./ARCHITECTURE.md) for system design
- 📊 Read [IMPLEMENTATION_SUMMARY.md](./IMPLEMENTATION_SUMMARY.md) for what's built
- 🐛 Check logs in `apps/backend/logs/`
- 🐳 Check Docker logs: `docker-compose logs`
