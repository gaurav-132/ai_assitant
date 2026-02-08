import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { Send, Loader, FileText, AlertCircle } from 'lucide-react';
import './Chat.css';

interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    sources?: Source[];
    createdAt: string;
}

interface Source {
    documentId: string;
    title: string;
    url: string;
    relevanceScore: number;
    snippet: string;
}

export default function Chat() {
    const { sessionId } = useParams();
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [currentSessionId, setCurrentSessionId] = useState<string | null>(sessionId || null);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (currentSessionId) {
            loadMessages();
        } else {
            createSession();
        }
    }, [currentSessionId]);

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const createSession = async () => {
        try {
            const response = await axios.post('/api/chat/sessions', {
                title: 'New Chat'
            });
            setCurrentSessionId(response.data.session.id);
        } catch (error) {
            console.error('Failed to create session:', error);
        }
    };

    const loadMessages = async () => {
        if (!currentSessionId) return;

        try {
            const response = await axios.get(`/api/chat/sessions/${currentSessionId}`);
            setMessages(response.data.messages);
        } catch (error) {
            console.error('Failed to load messages:', error);
        }
    };

    const sendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || !currentSessionId || loading) return;

        const userMessage = input.trim();
        setInput('');
        setLoading(true);

        // Add user message optimistically
        const tempUserMsg: Message = {
            id: Date.now().toString(),
            role: 'user',
            content: userMessage,
            createdAt: new Date().toISOString()
        };
        setMessages(prev => [...prev, tempUserMsg]);

        try {
            const response = await axios.post(
                `/api/chat/sessions/${currentSessionId}/messages`,
                { message: userMessage }
            );

            // Add assistant response
            const assistantMsg: Message = {
                id: (Date.now() + 1).toString(),
                role: 'assistant',
                content: response.data.answer,
                sources: response.data.sources,
                createdAt: new Date().toISOString()
            };

            setMessages(prev => [...prev, assistantMsg]);
        } catch (error) {
            console.error('Failed to send message:', error);
            // Show error message
            const errorMsg: Message = {
                id: (Date.now() + 1).toString(),
                role: 'assistant',
                content: 'Sorry, I encountered an error processing your question. Please try again.',
                createdAt: new Date().toISOString()
            };
            setMessages(prev => [...prev, errorMsg]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="chat-page">
            <div className="chat-container">
                <div className="chat-messages">
                    {messages.length === 0 ? (
                        <div className="chat-empty">
                            <h2>Ask me anything about your documents</h2>
                            <p>I'll search through your connected documents to find the answer</p>
                            <div className="example-questions">
                                <p className="example-label">Try asking:</p>
                                <button
                                    className="example-btn"
                                    onClick={() => setInput('What are the main topics in my documents?')}
                                >
                                    What are the main topics in my documents?
                                </button>
                                <button
                                    className="example-btn"
                                    onClick={() => setInput('Summarize the key points from my recent files')}
                                >
                                    Summarize the key points from my recent files
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            {messages.map((message) => (
                                <div key={message.id} className={`message message-${message.role}`}>
                                    <div className="message-avatar">
                                        {message.role === 'user' ? 'U' : 'AI'}
                                    </div>
                                    <div className="message-content">
                                        <div className="message-text">{message.content}</div>
                                        {message.sources && message.sources.length > 0 && (
                                            <div className="message-sources">
                                                <div className="sources-header">
                                                    <FileText size={16} />
                                                    <span>Sources</span>
                                                </div>
                                                <div className="sources-list">
                                                    {message.sources.map((source, idx) => (
                                                        <a
                                                            key={idx}
                                                            href={source.url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="source-item"
                                                        >
                                                            <div className="source-title">{source.title}</div>
                                                            <div className="source-snippet">{source.snippet}</div>
                                                            <div className="source-score">
                                                                Relevance: {(source.relevanceScore * 100).toFixed(0)}%
                                                            </div>
                                                        </a>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                            {loading && (
                                <div className="message message-assistant">
                                    <div className="message-avatar">AI</div>
                                    <div className="message-content">
                                        <div className="message-loading">
                                            <Loader className="animate-spin" size={16} />
                                            <span>Searching your documents...</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                            <div ref={messagesEndRef} />
                        </>
                    )}
                </div>

                <form onSubmit={sendMessage} className="chat-input-form">
                    <div className="chat-input-container">
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Ask a question about your documents..."
                            className="chat-input"
                            disabled={loading}
                        />
                        <button
                            type="submit"
                            disabled={!input.trim() || loading}
                            className="send-btn"
                        >
                            <Send size={20} />
                        </button>
                    </div>
                    <div className="chat-hint">
                        <AlertCircle size={14} />
                        <span>AI responses are based only on your connected documents</span>
                    </div>
                </form>
            </div>
        </div>
    );
}
