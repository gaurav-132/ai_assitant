import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Connectors from './pages/Connectors';
import Chat from './pages/Chat';
import Login from './pages/Login';
import AuthCallback from './pages/AuthCallback';
import { AuthProvider } from './contexts/AuthContext';

function App() {
    return (
        <AuthProvider>
            <BrowserRouter>
                <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route path="/auth/callback" element={<AuthCallback />} />
                    <Route path="/" element={<Layout />}>
                        <Route index element={<Navigate to="/connectors" replace />} />
                        <Route path="connectors" element={<Connectors />} />
                        <Route path="chat" element={<Chat />} />
                        <Route path="chat/:sessionId" element={<Chat />} />
                    </Route>
                </Routes>
            </BrowserRouter>
        </AuthProvider>
    );
}

export default App;
