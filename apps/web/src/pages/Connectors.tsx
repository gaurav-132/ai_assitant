import { useState, useEffect } from 'react';
import axios from 'axios';
import { Database, RefreshCw, Trash2, CheckCircle, XCircle, Clock, Loader } from 'lucide-react';
import './Connectors.css';

interface Connector {
    id: string;
    type: string;
    status: string;
    lastSyncAt: string | null;
    createdAt: string;
}

interface Document {
    id: string;
    title: string;
    mimeType: string;
    status: string;
    indexedAt: string | null;
    errorMessage: string | null;
}

export default function Connectors() {
    const [connectors, setConnectors] = useState<Connector[]>([]);
    const [documents, setDocuments] = useState<Document[]>([]);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const [connectorsRes, documentsRes] = await Promise.all([
                axios.get('/api/connectors'),
                axios.get('/api/documents')
            ]);
            setConnectors(connectorsRes.data.connectors);
            setDocuments(documentsRes.data.documents);
        } catch (error) {
            console.error('Failed to load data:', error);
        } finally {
            setLoading(false);
        }
    };

    const connectGoogleDrive = () => {
        window.location.href = '/api/auth/google';
    };

    const syncConnector = async (connectorId: string) => {
        setSyncing(true);
        try {
            await axios.post(`/api/connectors/${connectorId}/sync`);
            setTimeout(loadData, 2000); // Reload after 2 seconds
        } catch (error) {
            console.error('Sync failed:', error);
        } finally {
            setSyncing(false);
        }
    };

    const disconnectConnector = async (connectorId: string) => {
        if (!confirm('Are you sure you want to disconnect? All indexed documents will be removed.')) {
            return;
        }

        try {
            await axios.delete(`/api/connectors/${connectorId}`);
            loadData();
        } catch (error) {
            console.error('Disconnect failed:', error);
        }
    };

    if (loading) {
        return (
            <div className="page-loading">
                <Loader className="animate-spin" size={32} />
            </div>
        );
    }

    const hasConnector = connectors.length > 0;

    return (
        <div className="connectors-page">
            <div className="page-header">
                <div>
                    <h1>Connectors</h1>
                    <p className="page-subtitle">Connect your data sources to enable AI-powered search</p>
                </div>
            </div>

            {!hasConnector ? (
                <div className="empty-state">
                    <Database size={64} className="empty-icon" />
                    <h2>No Connectors Yet</h2>
                    <p>Connect Google Drive to start indexing your documents</p>
                    <button onClick={connectGoogleDrive} className="btn btn-primary">
                        <Database size={20} />
                        Connect Google Drive
                    </button>
                </div>
            ) : (
                <>
                    <div className="connectors-grid">
                        {connectors.map((connector) => (
                            <div key={connector.id} className="connector-card">
                                <div className="connector-header">
                                    <div className="connector-icon">
                                        <Database size={24} />
                                    </div>
                                    <div className="connector-info">
                                        <h3>Google Drive</h3>
                                        <span className={`status-badge status-${connector.status}`}>
                                            {connector.status}
                                        </span>
                                    </div>
                                </div>

                                <div className="connector-stats">
                                    <div className="stat">
                                        <span className="stat-label">Documents</span>
                                        <span className="stat-value">{documents.length}</span>
                                    </div>
                                    <div className="stat">
                                        <span className="stat-label">Indexed</span>
                                        <span className="stat-value">
                                            {documents.filter(d => d.status === 'indexed').length}
                                        </span>
                                    </div>
                                    <div className="stat">
                                        <span className="stat-label">Last Sync</span>
                                        <span className="stat-value">
                                            {connector.lastSyncAt
                                                ? new Date(connector.lastSyncAt).toLocaleDateString()
                                                : 'Never'}
                                        </span>
                                    </div>
                                </div>

                                <div className="connector-actions">
                                    <button
                                        onClick={() => syncConnector(connector.id)}
                                        disabled={syncing}
                                        className="btn btn-secondary"
                                    >
                                        <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />
                                        Sync Now
                                    </button>
                                    <button
                                        onClick={() => disconnectConnector(connector.id)}
                                        className="btn btn-danger"
                                    >
                                        <Trash2 size={16} />
                                        Disconnect
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="documents-section">
                        <h2>Indexed Documents</h2>
                        {documents.length === 0 ? (
                            <div className="empty-documents">
                                <p>No documents indexed yet. Click "Sync Now" to start indexing.</p>
                            </div>
                        ) : (
                            <div className="documents-list">
                                {documents.map((doc) => (
                                    <div key={doc.id} className="document-item">
                                        <div className="document-icon">
                                            {doc.status === 'indexed' && <CheckCircle size={20} className="text-success" />}
                                            {doc.status === 'pending' && <Clock size={20} className="text-warning" />}
                                            {doc.status === 'failed' && <XCircle size={20} className="text-error" />}
                                        </div>
                                        <div className="document-info">
                                            <div className="document-title">{doc.title}</div>
                                            <div className="document-meta">
                                                {doc.mimeType.includes('pdf') ? 'PDF' : 'Google Doc'} •
                                                {doc.status === 'indexed' && doc.indexedAt &&
                                                    ` Indexed ${new Date(doc.indexedAt).toLocaleDateString()}`}
                                                {doc.status === 'pending' && ' Indexing...'}
                                                {doc.status === 'failed' && ` Failed: ${doc.errorMessage}`}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
