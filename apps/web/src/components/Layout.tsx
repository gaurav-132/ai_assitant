import { Outlet, Navigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Database, MessageSquare, LogOut, Loader } from 'lucide-react';
import './Layout.css';

export default function Layout() {
    const { user, loading, logout } = useAuth();
    const location = useLocation();

    if (loading) {
        return (
            <div className="loading-screen">
                <Loader className="animate-spin" size={32} />
                <p>Loading...</p>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    return (
        <div className="layout">
            <aside className="sidebar">
                <div className="sidebar-header">
                    <div className="logo">
                        <MessageSquare size={24} />
                        <span>AI Assistant</span>
                    </div>
                </div>

                <nav className="sidebar-nav">
                    <Link
                        to="/connectors"
                        className={`nav-item ${location.pathname === '/connectors' ? 'active' : ''}`}
                    >
                        <Database size={20} />
                        <span>Connectors</span>
                    </Link>
                    <Link
                        to="/chat"
                        className={`nav-item ${location.pathname.startsWith('/chat') ? 'active' : ''}`}
                    >
                        <MessageSquare size={20} />
                        <span>Chat</span>
                    </Link>
                </nav>

                <div className="sidebar-footer">
                    <div className="user-info">
                        <div className="user-avatar">
                            {user.name?.charAt(0).toUpperCase() || 'U'}
                        </div>
                        <div className="user-details">
                            <div className="user-name">{user.name}</div>
                            <div className="user-email">{user.email}</div>
                        </div>
                    </div>
                    <button onClick={logout} className="logout-btn" title="Logout">
                        <LogOut size={18} />
                    </button>
                </div>
            </aside>

            <main className="main-content">
                <Outlet />
            </main>
        </div>
    );
}
