# Enterprise AI Assistant MVP - Architecture Design

## Executive Summary

A minimal, trustworthy AI document search assistant that allows users to connect Google Drive, index documents (Docs & PDFs), and ask natural language questions using RAG (Retrieval Augmented Generation).

**Core Value Proposition**: Fast, secure, read-only AI-powered document search with per-user data isolation.

---

## 1. System Architecture

### 1.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Frontend (React)                         │
│  ┌──────────────────┐              ┌──────────────────┐         │
│  │  Connectors UI   │              │     Chat UI      │         │
│  └──────────────────┘              └──────────────────┘         │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ HTTPS/REST API
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Backend (Node.js/Express)                     │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────────┐    │
│  │   Auth       │  │  Connector   │  │   Chat/Query       │    │
│  │   Service    │  │   Service    │  │   Service          │    │
│  └──────────────┘  └──────────────┘  └────────────────────┘    │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────────┐    │
│  │  Indexing    │  │  Embedding   │  │   RAG Engine       │    │
│  │  Service     │  │  Service     │  │                    │    │
│  └──────────────┘  └──────────────┘  └────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
        ▼                     ▼                     ▼
┌───────────────┐    ┌────────────────┐    ┌──────────────┐
│  PostgreSQL   │    │  Qdrant        │    │   Ollama     │
│  (Metadata)   │    │  (Vectors)     │    │   (LLM)      │
└───────────────┘    └────────────────┘    └──────────────┘
        │
        ▼
┌───────────────┐
│ Google Drive  │
│   API         │
└───────────────┘
```

### 1.2 Technology Stack

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Frontend | React + TypeScript | UI Components |
| Backend | Node.js + Express | API Server |
| Database | PostgreSQL | User data, metadata, connector state |
| Vector DB | Qdrant | Document embeddings & similarity search |
| LLM | Ollama (llama3.2 or mistral) | Self-hosted inference |
| Auth | Passport.js + Google OAuth | Authentication |
| Document Processing | pdf-parse, Google Docs API | Text extraction |
| Embeddings | @xenova/transformers (all-MiniLM-L6-v2) | Local embedding generation |

---

## 2. Database Schema

### 2.1 PostgreSQL Schema

```sql
-- Users table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    google_id VARCHAR(255) UNIQUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Connectors table
CREATE TABLE connectors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- 'google_drive'
    status VARCHAR(50) NOT NULL, -- 'active', 'disconnected', 'error'
    access_token TEXT,
    refresh_token TEXT,
    token_expiry TIMESTAMP,
    metadata JSONB, -- Store connector-specific config
    last_sync_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_id, type)
);

-- Documents table
CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    connector_id UUID NOT NULL REFERENCES connectors(id) ON DELETE CASCADE,
    external_id VARCHAR(500) NOT NULL, -- Google Drive file ID
    title VARCHAR(500) NOT NULL,
    mime_type VARCHAR(100),
    file_size BIGINT,
    url TEXT,
    indexed_at TIMESTAMP,
    status VARCHAR(50) NOT NULL, -- 'pending', 'indexed', 'failed'
    error_message TEXT,
    metadata JSONB, -- Store document-specific metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_id, external_id)
);

-- Document chunks table (for tracking what's in Qdrant)
CREATE TABLE document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    qdrant_point_id UUID NOT NULL,
    text_preview TEXT, -- First 200 chars for debugging
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(document_id, chunk_index)
);

-- Chat sessions table
CREATE TABLE chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(500),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Chat messages table
CREATE TABLE chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL, -- 'user', 'assistant'
    content TEXT NOT NULL,
    sources JSONB, -- Array of document references
    created_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_connectors_user_id ON connectors(user_id);
CREATE INDEX idx_documents_user_id ON documents(user_id);
CREATE INDEX idx_documents_connector_id ON documents(connector_id);
CREATE INDEX idx_documents_status ON documents(status);
CREATE INDEX idx_document_chunks_document_id ON document_chunks(document_id);
CREATE INDEX idx_chat_sessions_user_id ON chat_sessions(user_id);
CREATE INDEX idx_chat_messages_session_id ON chat_messages(session_id);
```

### 2.2 Qdrant Vector Schema

```javascript
// Collection configuration
{
  "collection_name": "documents",
  "vectors": {
    "size": 384,  // all-MiniLM-L6-v2 embedding dimension
    "distance": "Cosine"
  },
  "payload_schema": {
    "user_id": "keyword",      // For per-user isolation (CRITICAL)
    "document_id": "keyword",   // Reference to PostgreSQL
    "chunk_index": "integer",   // Chunk position in document
    "text": "text",             // Full chunk text
    "title": "keyword",         // Document title
    "mime_type": "keyword",     // File type
    "url": "keyword",           // Link to original
    "indexed_at": "integer"     // Unix timestamp
  }
}

// Payload index for fast filtering
// CRITICAL: Always filter by user_id to enforce data isolation
await qdrantClient.createPayloadIndex("documents", {
  field_name: "user_id",
  field_schema: "keyword"
});
```

**Data Isolation Strategy**: Every query to Qdrant MUST include a filter on `user_id` to ensure users only access their own documents.

---

## 3. Document Indexing Flow

### 3.1 Indexing Pipeline

```
┌─────────────────────────────────────────────────────────────────┐
│                    DOCUMENT INDEXING FLOW                        │
└─────────────────────────────────────────────────────────────────┘

1. User connects Google Drive
   └─> OAuth flow → Store tokens in DB

2. Trigger initial sync
   └─> Fetch file list from Google Drive API
       (Filter: mimeType = 'application/pdf' OR 
                'application/vnd.google-apps.document')
   └─> Limit: 100 documents for MVP
   └─> Store metadata in PostgreSQL (status: 'pending')

3. For each document:
   ┌─────────────────────────────────────────────────────────┐
   │ a) Download/Export content                              │
   │    - PDF: Download binary                               │
   │    - Google Doc: Export as plain text                   │
   │                                                          │
   │ b) Extract text                                         │
   │    - PDF: Use pdf-parse library                         │
   │    - Google Doc: Already text                           │
   │                                                          │
   │ c) Chunk text                                           │
   │    - Strategy: Sliding window                           │
   │    - Chunk size: 512 tokens (~400 words)                │
   │    - Overlap: 50 tokens                                 │
   │    - Preserve sentence boundaries                       │
   │                                                          │
   │ d) Generate embeddings                                  │
   │    - Model: all-MiniLM-L6-v2 (384 dimensions)           │
   │    - Run locally via @xenova/transformers               │
   │    - Batch size: 10 chunks at a time                    │
   │                                                          │
   │ e) Store in Qdrant                                      │
   │    - Insert vector + payload                            │
   │    - Include user_id for isolation                      │
   │    - Store chunk metadata                               │
   │                                                          │
   │ f) Update PostgreSQL                                    │
   │    - Mark document as 'indexed'                         │
   │    - Record chunk references                            │
   │    - Update indexed_at timestamp                        │
   └─────────────────────────────────────────────────────────┘

4. Handle errors
   └─> Mark document as 'failed'
   └─> Store error message
   └─> Continue with next document
```

### 3.2 Chunking Strategy

```javascript
// Chunking configuration
const CHUNK_CONFIG = {
  maxTokens: 512,        // Maximum tokens per chunk
  overlapTokens: 50,     // Overlap between chunks
  minChunkSize: 100,     // Minimum viable chunk size
  preserveSentences: true // Don't split mid-sentence
};

// Chunking algorithm (pseudocode)
function chunkDocument(text, config) {
  const sentences = splitIntoSentences(text);
  const chunks = [];
  let currentChunk = [];
  let currentTokenCount = 0;
  
  for (const sentence of sentences) {
    const sentenceTokens = countTokens(sentence);
    
    if (currentTokenCount + sentenceTokens > config.maxTokens) {
      // Save current chunk
      if (currentTokenCount >= config.minChunkSize) {
        chunks.push({
          text: currentChunk.join(' '),
          tokenCount: currentTokenCount
        });
      }
      
      // Start new chunk with overlap
      const overlapSentences = getLastSentences(
        currentChunk, 
        config.overlapTokens
      );
      currentChunk = [...overlapSentences, sentence];
      currentTokenCount = countTokens(currentChunk.join(' '));
    } else {
      currentChunk.push(sentence);
      currentTokenCount += sentenceTokens;
    }
  }
  
  // Add final chunk
  if (currentTokenCount >= config.minChunkSize) {
    chunks.push({
      text: currentChunk.join(' '),
      tokenCount: currentTokenCount
    });
  }
  
  return chunks;
}
```

---

## 4. Chat Request Lifecycle

### 4.1 Query Processing Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    CHAT REQUEST LIFECYCLE                        │
└─────────────────────────────────────────────────────────────────┘

1. User submits question
   └─> POST /api/chat/message
   └─> Validate authentication
   └─> Create chat message record (role: 'user')

2. Generate query embedding
   └─> Use same model as indexing (all-MiniLM-L6-v2)
   └─> Convert question to 384-dim vector

3. Retrieve relevant chunks (RAG Retrieval)
   ┌─────────────────────────────────────────────────────────┐
   │ Query Qdrant:                                            │
   │ - Vector similarity search                               │
   │ - Filter: user_id = current_user.id (CRITICAL)           │
   │ - Limit: Top 5 chunks                                    │
   │ - Score threshold: > 0.7                                 │
   └─────────────────────────────────────────────────────────┘

4. Build context
   └─> Combine retrieved chunks
   └─> Include metadata (title, source URL)
   └─> Format for LLM consumption

5. Generate response (RAG Generation)
   ┌─────────────────────────────────────────────────────────┐
   │ Call Ollama:                                             │
   │ - Model: llama3.2 or mistral                             │
   │ - System prompt + context + user question                │
   │ - Temperature: 0.3 (factual responses)                   │
   │ - Max tokens: 500                                        │
   └─────────────────────────────────────────────────────────┘

6. Post-process response
   └─> Extract source citations
   └─> Format markdown
   └─> Store assistant message in DB

7. Return to user
   └─> Response text
   └─> Source documents with links
   └─> Confidence indicators
```

### 4.2 RAG Implementation

```javascript
// RAG Query Handler
async function handleChatQuery(userId, sessionId, question) {
  try {
    // Step 1: Generate query embedding
    const queryEmbedding = await generateEmbedding(question);
    
    // Step 2: Search Qdrant with user isolation
    const searchResults = await qdrantClient.search("documents", {
      vector: queryEmbedding,
      filter: {
        must: [
          { key: "user_id", match: { value: userId } }
        ]
      },
      limit: 5,
      score_threshold: 0.7
    });
    
    // Step 3: Build context from results
    const context = searchResults.map((result, idx) => {
      return `[Source ${idx + 1}: ${result.payload.title}]\n${result.payload.text}`;
    }).join('\n\n---\n\n');
    
    // Step 4: Construct prompt
    const systemPrompt = getSystemPrompt();
    const userPrompt = buildUserPrompt(question, context);
    
    // Step 5: Call Ollama
    const response = await fetch('http://localhost:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama3.2',
        prompt: userPrompt,
        system: systemPrompt,
        temperature: 0.3,
        max_tokens: 500,
        stream: false
      })
    });
    
    const { response: answer } = await response.json();
    
    // Step 6: Format sources
    const sources = searchResults.map(result => ({
      documentId: result.payload.document_id,
      title: result.payload.title,
      url: result.payload.url,
      relevanceScore: result.score
    }));
    
    // Step 7: Save to database
    await saveChatMessage(sessionId, userId, 'assistant', answer, sources);
    
    return {
      answer,
      sources,
      hasResults: searchResults.length > 0
    };
    
  } catch (error) {
    throw new ChatError('Failed to process query', error);
  }
}
```

---

## 5. System Prompt

```javascript
const SYSTEM_PROMPT = `You are an enterprise AI document assistant. Your role is to help users find and understand information from their connected documents.

CORE RESPONSIBILITIES:
1. Answer questions based ONLY on the provided document context
2. Cite sources explicitly using [Source N] notation
3. Be concise and factual - no speculation or hallucination
4. If the context doesn't contain the answer, say so clearly

RESPONSE GUIDELINES:
- Start with a direct answer to the user's question
- Support your answer with specific quotes or references from the sources
- Use markdown formatting for clarity (bold, lists, etc.)
- Include source citations inline: "According to [Source 1], ..."
- If multiple sources provide different information, acknowledge this
- Keep responses under 300 words unless more detail is explicitly requested

LIMITATIONS:
- You can only access documents the user has connected
- You cannot edit, create, or modify documents
- You cannot access real-time or external information
- You cannot perform actions outside of answering questions

WHEN CONTEXT IS INSUFFICIENT:
If the provided context doesn't contain enough information to answer the question, respond with:
"I couldn't find relevant information in your connected documents to answer this question. You may want to:
- Rephrase your question
- Check if the relevant documents are connected
- Verify the documents contain this information"

TONE:
Professional, helpful, and precise. You're a trusted assistant, not a chatbot.`;

function buildUserPrompt(question, context) {
  if (!context || context.trim().length === 0) {
    return `User Question: ${question}\n\nContext: No relevant documents found.\n\nPlease inform the user that no relevant information was found in their connected documents.`;
  }
  
  return `User Question: ${question}

Context from User's Documents:
${context}

Instructions: Answer the user's question based on the context above. Cite sources using [Source N] notation. Be concise and factual.`;
}
```

---

## 6. API Endpoints

### 6.1 Authentication & Connectors

```javascript
// Authentication
POST   /api/auth/google              // Initiate Google OAuth
GET    /api/auth/google/callback     // OAuth callback
POST   /api/auth/logout              // Logout
GET    /api/auth/me                  // Get current user

// Connectors
GET    /api/connectors               // List user's connectors
POST   /api/connectors/google-drive  // Connect Google Drive
DELETE /api/connectors/:id           // Disconnect
POST   /api/connectors/:id/sync      // Trigger manual sync
GET    /api/connectors/:id/status    // Get sync status

// Documents
GET    /api/documents                // List indexed documents
GET    /api/documents/:id            // Get document details
DELETE /api/documents/:id            // Remove from index
GET    /api/documents/stats          // Indexing statistics
```

### 6.2 Chat

```javascript
// Chat Sessions
GET    /api/chat/sessions            // List user's chat sessions
POST   /api/chat/sessions            // Create new session
GET    /api/chat/sessions/:id        // Get session with messages
DELETE /api/chat/sessions/:id        // Delete session

// Chat Messages
POST   /api/chat/sessions/:id/messages  // Send message
GET    /api/chat/sessions/:id/messages  // Get message history
```

---

## 7. Error Handling Strategy

### 7.1 Error Categories

```javascript
// Error hierarchy
class AppError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
  }
}

// Specific error types
class AuthenticationError extends AppError {
  constructor(message = 'Authentication failed') {
    super(message, 401, 'AUTH_ERROR');
  }
}

class ConnectorError extends AppError {
  constructor(message, details) {
    super(message, 502, 'CONNECTOR_ERROR');
    this.details = details;
  }
}

class IndexingError extends AppError {
  constructor(message, documentId) {
    super(message, 500, 'INDEXING_ERROR');
    this.documentId = documentId;
  }
}

class QueryError extends AppError {
  constructor(message) {
    super(message, 500, 'QUERY_ERROR');
  }
}

class RateLimitError extends AppError {
  constructor(message = 'Rate limit exceeded') {
    super(message, 429, 'RATE_LIMIT');
  }
}
```

### 7.2 Error Handling Patterns

```javascript
// Global error handler middleware
function errorHandler(err, req, res, next) {
  // Log error
  logger.error({
    error: err.message,
    stack: err.stack,
    code: err.code,
    userId: req.user?.id,
    path: req.path,
    method: req.method
  });
  
  // Don't leak internal errors to client
  if (!err.isOperational) {
    return res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
      requestId: req.id
    });
  }
  
  // Send operational errors to client
  res.status(err.statusCode).json({
    error: err.message,
    code: err.code,
    details: err.details,
    requestId: req.id
  });
}

// Connector-specific error handling
async function syncGoogleDrive(connectorId) {
  try {
    const connector = await getConnector(connectorId);
    
    // Refresh token if expired
    if (isTokenExpired(connector.token_expiry)) {
      try {
        await refreshGoogleToken(connector);
      } catch (error) {
        throw new ConnectorError(
          'Failed to refresh Google Drive access token',
          { action: 'reconnect_required' }
        );
      }
    }
    
    // Fetch files
    const files = await fetchGoogleDriveFiles(connector);
    
    // Index each file
    for (const file of files) {
      try {
        await indexDocument(connector.user_id, connector.id, file);
      } catch (error) {
        // Log but continue with other files
        logger.error({
          error: 'Document indexing failed',
          documentId: file.id,
          message: error.message
        });
        
        await markDocumentFailed(file.id, error.message);
      }
    }
    
  } catch (error) {
    if (error instanceof ConnectorError) {
      throw error;
    }
    throw new ConnectorError('Sync failed', { originalError: error.message });
  }
}

// Query error handling with fallbacks
async function handleChatQuery(userId, sessionId, question) {
  try {
    // Attempt RAG query
    return await performRAGQuery(userId, question);
    
  } catch (error) {
    // If Qdrant is down
    if (error.code === 'ECONNREFUSED') {
      throw new QueryError('Search service temporarily unavailable');
    }
    
    // If Ollama is down
    if (error.message.includes('Ollama')) {
      throw new QueryError('AI service temporarily unavailable');
    }
    
    // Generic query error
    throw new QueryError('Failed to process your question');
  }
}
```

### 7.3 User-Facing Error Messages

```javascript
const ERROR_MESSAGES = {
  // Authentication
  'AUTH_ERROR': {
    title: 'Authentication Failed',
    message: 'Please sign in again to continue.',
    action: 'Sign In'
  },
  
  // Connector errors
  'CONNECTOR_ERROR': {
    title: 'Connection Issue',
    message: 'Unable to connect to Google Drive. Please reconnect your account.',
    action: 'Reconnect'
  },
  
  // Indexing errors
  'INDEXING_ERROR': {
    title: 'Indexing Failed',
    message: 'Some documents couldn\'t be indexed. You can retry or skip them.',
    action: 'View Details'
  },
  
  // Query errors
  'QUERY_ERROR': {
    title: 'Search Failed',
    message: 'We couldn\'t process your question. Please try again.',
    action: 'Retry'
  },
  
  // Rate limiting
  'RATE_LIMIT': {
    title: 'Too Many Requests',
    message: 'Please wait a moment before trying again.',
    action: 'OK'
  },
  
  // No results
  'NO_RESULTS': {
    title: 'No Results Found',
    message: 'We couldn\'t find relevant information in your documents.',
    action: 'Refine Question'
  }
};
```

---

## 8. Security & Data Isolation

### 8.1 Security Measures

```javascript
// 1. Authentication middleware
function requireAuth(req, res, next) {
  if (!req.user) {
    throw new AuthenticationError();
  }
  next();
}

// 2. User isolation middleware
function enforceUserIsolation(req, res, next) {
  // Attach user context to all queries
  req.userContext = {
    userId: req.user.id,
    email: req.user.email
  };
  next();
}

// 3. Qdrant query wrapper (CRITICAL)
async function searchUserDocuments(userId, queryVector, options = {}) {
  // ALWAYS include user_id filter
  const filter = {
    must: [
      { key: "user_id", match: { value: userId } },
      ...(options.additionalFilters || [])
    ]
  };
  
  return await qdrantClient.search("documents", {
    vector: queryVector,
    filter,
    limit: options.limit || 5,
    score_threshold: options.scoreThreshold || 0.7
  });
}

// 4. Database query wrapper
async function getUserDocuments(userId, filters = {}) {
  return await db.documents.findMany({
    where: {
      user_id: userId,
      ...filters
    }
  });
}

// 5. Token encryption
const crypto = require('crypto');

function encryptToken(token) {
  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    process.env.ENCRYPTION_KEY,
    iv
  );
  // ... encryption logic
}

function decryptToken(encryptedToken) {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    process.env.ENCRYPTION_KEY,
    iv
  );
  // ... decryption logic
}
```

### 8.2 Data Isolation Checklist

- ✅ All Qdrant queries MUST filter by `user_id`
- ✅ All PostgreSQL queries MUST include `user_id` in WHERE clause
- ✅ OAuth tokens encrypted at rest
- ✅ No cross-user data leakage in API responses
- ✅ Session-based authentication with secure cookies
- ✅ HTTPS only in production
- ✅ Rate limiting per user
- ✅ Input validation and sanitization
- ✅ SQL injection prevention (parameterized queries)
- ✅ XSS prevention (output encoding)

---

## 9. Performance Considerations

### 9.1 Optimization Strategies

```javascript
// 1. Batch embedding generation
async function generateEmbeddingsBatch(texts, batchSize = 10) {
  const embeddings = [];
  
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const batchEmbeddings = await embedder.embed(batch);
    embeddings.push(...batchEmbeddings);
  }
  
  return embeddings;
}

// 2. Qdrant batch upsert
async function indexDocumentChunks(userId, documentId, chunks) {
  const points = chunks.map((chunk, idx) => ({
    id: uuidv4(),
    vector: chunk.embedding,
    payload: {
      user_id: userId,
      document_id: documentId,
      chunk_index: idx,
      text: chunk.text,
      // ... other metadata
    }
  }));
  
  // Batch insert (100 at a time)
  const batchSize = 100;
  for (let i = 0; i < points.length; i += batchSize) {
    const batch = points.slice(i, i + batchSize);
    await qdrantClient.upsert("documents", { points: batch });
  }
}

// 3. Caching strategy
const NodeCache = require('node-cache');
const embeddingCache = new NodeCache({ stdTTL: 3600 }); // 1 hour

async function getCachedEmbedding(text) {
  const cacheKey = crypto.createHash('md5').update(text).digest('hex');
  
  let embedding = embeddingCache.get(cacheKey);
  if (!embedding) {
    embedding = await generateEmbedding(text);
    embeddingCache.set(cacheKey, embedding);
  }
  
  return embedding;
}

// 4. Background job queue for indexing
const Queue = require('bull');
const indexingQueue = new Queue('document-indexing');

indexingQueue.process(async (job) => {
  const { userId, connectorId, fileId } = job.data;
  await indexDocument(userId, connectorId, fileId);
});

// Add to queue instead of blocking
async function queueDocumentIndexing(userId, connectorId, files) {
  for (const file of files) {
    await indexingQueue.add({
      userId,
      connectorId,
      fileId: file.id
    });
  }
}
```

### 9.2 Monitoring & Metrics

```javascript
// Key metrics to track
const metrics = {
  // Indexing
  'indexing.documents.total': 'counter',
  'indexing.documents.success': 'counter',
  'indexing.documents.failed': 'counter',
  'indexing.duration': 'histogram',
  'indexing.chunks_per_document': 'histogram',
  
  // Queries
  'queries.total': 'counter',
  'queries.duration': 'histogram',
  'queries.qdrant_search_time': 'histogram',
  'queries.llm_generation_time': 'histogram',
  'queries.results_found': 'histogram',
  
  // Errors
  'errors.total': 'counter',
  'errors.by_type': 'counter',
  
  // Resources
  'qdrant.collection_size': 'gauge',
  'postgres.connection_pool': 'gauge'
};
```

---

## 10. MVP Limitations & Future Enhancements

### 10.1 MVP Scope Limitations

**What's NOT included in MVP:**
- ❌ Document editing or creation
- ❌ Real-time collaboration
- ❌ Advanced filters (date ranges, file types in UI)
- ❌ Multi-language support
- ❌ Export/sharing of chat sessions
- ❌ Custom AI model fine-tuning
- ❌ Slack/Teams integrations
- ❌ Advanced analytics dashboard
- ❌ Multi-connector support (only Google Drive)
- ❌ Automatic re-indexing on document changes

**MVP Constraints:**
- Maximum 100 documents per user
- Maximum 10 MB per document
- Maximum 5 chat sessions per user
- Rate limit: 20 queries per minute

### 10.2 Future Enhancements (Post-MVP)

**Phase 2:**
- Add Dropbox, OneDrive connectors
- Increase document limits
- Add document filters in UI
- Implement webhook-based auto-sync
- Add conversation history export

**Phase 3:**
- Multi-modal support (images, tables)
- Advanced search operators
- Team workspaces with shared documents
- Custom embedding models
- A/B testing different LLMs

---

## 11. Deployment Architecture

```yaml
# Docker Compose for local development
version: '3.8'

services:
  postgres:
    image: postgres:15
    environment:
      POSTGRES_DB: ai_assistant
      POSTGRES_USER: admin
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  qdrant:
    image: qdrant/qdrant:latest
    ports:
      - "6333:6333"
    volumes:
      - qdrant_data:/qdrant/storage

  ollama:
    image: ollama/ollama:latest
    ports:
      - "11434:11434"
    volumes:
      - ollama_data:/root/.ollama
    # Pull model on startup
    command: >
      sh -c "ollama serve & sleep 5 && ollama pull llama3.2"

  backend:
    build: ./backend
    ports:
      - "3001:3001"
    environment:
      DATABASE_URL: postgresql://admin:${DB_PASSWORD}@postgres:5432/ai_assistant
      QDRANT_URL: http://qdrant:6333
      OLLAMA_URL: http://ollama:11434
      GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID}
      GOOGLE_CLIENT_SECRET: ${GOOGLE_CLIENT_SECRET}
      SESSION_SECRET: ${SESSION_SECRET}
      ENCRYPTION_KEY: ${ENCRYPTION_KEY}
    depends_on:
      - postgres
      - qdrant
      - ollama

  frontend:
    build: ./frontend
    ports:
      - "3000:3000"
    environment:
      REACT_APP_API_URL: http://localhost:3001
    depends_on:
      - backend

volumes:
  postgres_data:
  qdrant_data:
  ollama_data:
```

---

## 12. Implementation Checklist

### Phase 1: Foundation (Week 1)
- [ ] Set up project structure
- [ ] Configure PostgreSQL database
- [ ] Set up Qdrant instance
- [ ] Install and configure Ollama
- [ ] Implement authentication (Google OAuth)
- [ ] Create database migrations

### Phase 2: Connectors (Week 2)
- [ ] Implement Google Drive OAuth flow
- [ ] Build connector management API
- [ ] Create document fetching service
- [ ] Implement text extraction (PDF + Google Docs)
- [ ] Build chunking algorithm
- [ ] Set up embedding generation

### Phase 3: Indexing (Week 3)
- [ ] Create indexing pipeline
- [ ] Implement Qdrant integration
- [ ] Build background job queue
- [ ] Add error handling and retry logic
- [ ] Create indexing status tracking
- [ ] Build Connectors UI

### Phase 4: Chat & RAG (Week 4)
- [ ] Implement RAG query pipeline
- [ ] Integrate Ollama for generation
- [ ] Build chat session management
- [ ] Create system prompt
- [ ] Implement source citation
- [ ] Build Chat UI

### Phase 5: Polish & Testing (Week 5)
- [ ] End-to-end testing
- [ ] Error handling refinement
- [ ] Performance optimization
- [ ] Security audit
- [ ] Documentation
- [ ] Deployment setup

---

## Conclusion

This architecture provides a **solid foundation** for a trustworthy, fast, and simple AI document search assistant. The design prioritizes:

1. **Security**: Per-user data isolation at every layer
2. **Simplicity**: Only two screens, focused functionality
3. **Performance**: Efficient indexing and retrieval
4. **Reliability**: Comprehensive error handling
5. **Scalability**: Ready for future enhancements

The MVP can be built in **4-5 weeks** with a small team and provides immediate value to users while maintaining a clear path for future expansion.
