import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import axios, { InternalAxiosRequestConfig } from 'axios';

interface User {
    id: string;
    email: string;
    name: string;
    createdAt: string;
}

interface AuthContextType {
    user: User | null;
    loading: boolean;
    login: () => void;
    logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_URL = 'http://localhost:8000';
axios.defaults.baseURL = API_URL;

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    // 1. Centralized Logout
    const logout = useCallback(() => {
        localStorage.removeItem('token');
        delete axios.defaults.headers.common['Authorization'];
        setUser(null);
        if (window.location.pathname !== '/login') {
            window.location.href = '/login';
        }
    }, []);

    // 2. Setup Interceptors
    useEffect(() => {
        // Request Interceptor: Attach token
        const requestInterceptor = axios.interceptors.request.use(
            (config: InternalAxiosRequestConfig) => {
                const token = localStorage.getItem('token');
                if (token && config.headers) {
                    config.headers.Authorization = `Bearer ${token}`;
                }
                return config;
            },
            (error) => Promise.reject(error)
        );

        // Response Interceptor: Handle 401s
        const responseInterceptor = axios.interceptors.response.use(
            (response) => response,
            (error) => {
                if (error.response?.status === 401) {
                    logout();
                }
                return Promise.reject(error);
            }
        );

        return () => {
            axios.interceptors.request.eject(requestInterceptor);
            axios.interceptors.response.eject(responseInterceptor);
        };
    }, [logout]);

    // 3. Initialize Auth (Handle Callback + Check User)
    useEffect(() => {
        const initAuth = async () => {
            const params = new URLSearchParams(window.location.search);
            const tokenFromUrl = params.get('token');

            let activeToken = localStorage.getItem('token');

            if (tokenFromUrl) {
                console.log('Token found in URL, initializing state...');
                localStorage.setItem('token', tokenFromUrl);
                activeToken = tokenFromUrl;
                // Move setToken here so the interceptors follow the state
                setLoading(true); // Ensure we show loading while transitioning

                // Clean the URL immediately
                window.history.replaceState({}, document.title, window.location.pathname);
            }

            if (!activeToken) {
                setLoading(false);
                return;
            }

            try {
                // Manually set header for this specific initial check if state hasn't propagated
                const response = await axios.get('/api/auth/me', {
                    headers: { Authorization: `Bearer ${activeToken}` }
                });
                setUser(response.data.user);
            } catch (error) {
                console.error('Initial auth check failed:', error);
                logout(); // Clear bad token
            } finally {
                setLoading(false);
            }
        };

        initAuth();
    }, [logout]);

    const login = () => {
        window.location.href = `${API_URL}/api/auth/google`;
    };

    return (
        <AuthContext.Provider value={{ user, loading, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}


