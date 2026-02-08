import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export default function AuthCallback() {
    const navigate = useNavigate();

    useEffect(() => {
        // The token is already handled by AuthContext interceptors and init logic
        // We just need a moment for the context to update before redirecting
        const timer = setTimeout(() => {
            navigate('/connectors');
        }, 500);

        return () => clearTimeout(timer);
    }, [navigate]);

    return (
        <div className="flex items-center justify-center min-h-screen bg-slate-900 text-white">
            <div className="flex flex-col items-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-500 mb-4"></div>
                <p className="text-lg font-medium">Finalizing login...</p>
            </div>
        </div>
    );
}

