import { useEffect, useRef, useState } from 'react';
import { connectWS } from './ws';
import { auth } from './firebase';
import { 
    onAuthStateChanged, 
    signInWithEmailAndPassword, 
    createUserWithEmailAndPassword,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
    updateProfile
} from 'firebase/auth';

export default function App() {
    const timer = useRef(null);
    const socket = useRef(null);
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    
    // Server selection state
    const [selectedPort, setSelectedPort] = useState(4000);
    
    // Auth UI state
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isRegistering, setIsRegistering] = useState(false);
    const [authError, setAuthError] = useState('');

    const [typers, setTypers] = useState([]);
    const [messages, setMessages] = useState([]);
    const [text, setText] = useState('');
    const [socketError, setSocketError] = useState('');

    // Handle Auth State
    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
            setUser(firebaseUser);
            setAuthLoading(false);
        });
        return () => unsubscribe();
    }, []);

    // Handle Socket Connection when user is available
    useEffect(() => {
        // Prevent connecting before displayName is set during registration
        if (!user || (!user.displayName && isRegistering)) {
            if (socket.current) {
                socket.current.disconnect();
                socket.current = null;
            }
            return;
        }

        let isMounted = true;
        let tokenRefreshInterval;

        const setupSocket = async () => {
            try {
                const token = await user.getIdToken();
                if (!isMounted) return;

                socket.current = connectWS(token, selectedPort);

                socket.current.on('connect', () => {
                    setSocketError('');
                    // Join default room
                    socket.current.emit('ROOM:JOIN', { room: 'group' }, (response) => {
                        if (response && response.status === 'success') {
                            console.log(`Successfully joined room: ${response.room}`);
                        } else {
                            console.error('Failed to join room:', response?.message);
                        }
                    });
                });

                socket.current.on('connect_error', async (err) => {
                    console.error('Socket connect_error:', err.message);
                    if (err.message.includes('Token expired')) {
                        // Attempt to refresh token
                        try {
                            const newToken = await user.getIdToken(true);
                            if (socket.current) {
                                socket.current.auth.token = newToken;
                                socket.current.connect(); // Retry connection
                            }
                        } catch (refreshErr) {
                            setSocketError('Session expired. Please log in again.');
                            signOut(auth);
                        }
                    } else if (err.message.includes('Invalid token') || err.message.includes('Authentication error')) {
                        setSocketError('Authentication failed. Please log in again.');
                        signOut(auth);
                    } else {
                        setSocketError(`Connection error: ${err.message}`);
                    }
                });

                socket.current.on('ROOM:NOTICE', (noticeMsg) => {
                    console.log(noticeMsg);
                });

                socket.current.on('CHAT:MESSAGE', (msg) => {
                    console.log('msg', msg);
                    setMessages((prev) => [...prev, msg]);
                });

                socket.current.on('CHAT:TYPING', (displayName) => {
                    setTypers((prev) => {
                        if (!prev.includes(displayName)) return [...prev, displayName];
                        return prev;
                    });
                });

                socket.current.on('CHAT:STOP_TYPING', (displayName) => {
                    setTypers((prev) => prev.filter((t) => t !== displayName));
                });

                // Handle auto-refresh of token for Firebase proactively
                tokenRefreshInterval = setInterval(async () => {
                    if (socket.current) {
                        try {
                            const newToken = await user.getIdToken(true);
                            socket.current.auth.token = newToken;
                        } catch(e) {
                            console.error("Token refresh interval failed", e);
                        }
                    }
                }, 1000 * 60 * 30); // 30 minutes

            } catch (err) {
                console.error("Failed to get token", err);
                setSocketError('Failed to authenticate session.');
            }
        };

        setupSocket();

        return () => {
            isMounted = false;
            clearInterval(tokenRefreshInterval);
            if (socket.current) {
                socket.current.off('connect');
                socket.current.off('connect_error');
                socket.current.off('ROOM:NOTICE');
                socket.current.off('CHAT:MESSAGE');
                socket.current.off('CHAT:TYPING');
                socket.current.off('CHAT:STOP_TYPING');
                socket.current.disconnect();
                socket.current = null;
            }
        };
    }, [user, selectedPort]);

    // Handle typing events
    useEffect(() => {
        if (!user || !socket.current) return;
        const displayName = user.displayName || user.email?.split('@')[0] || "Anonymous";

        if (text) {
            socket.current.emit('CHAT:TYPING', displayName);
            clearTimeout(timer.current);
        }

        timer.current = setTimeout(() => {
            if (socket.current) {
                socket.current.emit('CHAT:STOP_TYPING', displayName);
            }
        }, 1000);

        return () => clearTimeout(timer.current);
    }, [text, user]);

    const handleEmailAuth = async (e) => {
        e.preventDefault();
        setAuthError('');
        try {
            if (isRegistering) {
                if (!name.trim()) throw new Error('Name is required');
                if (password.length < 6) throw new Error('Password must be at least 6 characters');
                
                const userCredential = await createUserWithEmailAndPassword(auth, email, password);
                await updateProfile(userCredential.user, { displayName: name.trim() });
                await userCredential.user.getIdToken(true); // Force token refresh with new name claim
                
                // Force an update to the local user state while maintaining prototype methods
                const userClone = Object.assign(Object.create(Object.getPrototypeOf(auth.currentUser)), auth.currentUser);
                setUser(userClone);
            } else {
                await signInWithEmailAndPassword(auth, email, password);
            }
        } catch (err) {
            setAuthError(err.message);
        }
    };

    const handleGoogleAuth = async () => {
        setAuthError('');
        try {
            const provider = new GoogleAuthProvider();
            await signInWithPopup(auth, provider);
        } catch (err) {
            setAuthError(err.message);
        }
    };

    function formatTime(ts) {
        const d = new Date(ts);
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return `${hh}:${mm}`;
    }

    function sendMessage() {
        if (!user || !socket.current) return;
        const t = text.trim();
        if (!t) return;

        const displayName = user.displayName || user.email?.split('@')[0] || "Anonymous";

        const msg = {
            id: Date.now(),
            sender: displayName,
            text: t,
            ts: Date.now(),
        };
        setMessages((m) => [...m, msg]);

        socket.current.emit('CHAT:MESSAGE', msg, (response) => {
            if (response && response.status === 'delivered') {
                console.log(`Message ${response.id} delivered`);
            }
        });

        setText('');
    }

    function handleKeyDown(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    }

    if (authLoading) {
        return <div className="min-h-screen flex items-center justify-center bg-zinc-100">Loading...</div>;
    }

    const currentDisplayName = user ? (user.displayName || user.email?.split('@')[0] || "Anonymous") : "";

    return (
        <div className="min-h-screen flex items-center justify-center bg-zinc-100 p-4 font-inter">
            {!user ? (
                // Auth UI
                <div className="fixed inset-0 flex items-center justify-center z-40">
                    <div className="bg-white rounded-xl shadow-lg max-w-md w-full p-6 mx-4">
                        <h1 className="text-xl font-semibold text-black">
                            {isRegistering ? 'Create an Account' : 'Sign in to Chit-Chat'}
                        </h1>
                        <p className="text-sm text-gray-500 mt-1 mb-4">
                            Please authenticate to securely connect to the chat.
                        </p>
                        
                        <div className="mb-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1">Select Server Instance</label>
                            <select 
                                value={selectedPort} 
                                onChange={(e) => setSelectedPort(Number(e.target.value))}
                                className="w-full border border-gray-200 rounded-md px-3 py-2 outline-green-500 bg-gray-50 text-sm"
                            >
                                <option value={4000}>Load Balancer (Port 4000)</option>
                                <option value={4600}>Server 1 (Port 4600)</option>
                                <option value={4601}>Server 2 (Port 4601)</option>
                            </select>
                        </div>
                        
                        {authError && <div className="mb-4 text-red-500 text-sm bg-red-50 p-2 rounded">{authError}</div>}
                        
                        <form onSubmit={handleEmailAuth} className="space-y-3">
                            {isRegistering && (
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="w-full border border-gray-200 rounded-md px-3 py-2 outline-green-500 placeholder-gray-400"
                                    placeholder="Full name"
                                    required
                                />
                            )}
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full border border-gray-200 rounded-md px-3 py-2 outline-green-500 placeholder-gray-400"
                                placeholder="Email address"
                                required
                            />
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full border border-gray-200 rounded-md px-3 py-2 outline-green-500 placeholder-gray-400"
                                placeholder="Password"
                                required
                            />
                            <button
                                type="submit"
                                className="w-full mt-2 px-4 py-2 rounded-full bg-green-500 text-white font-medium cursor-pointer">
                                {isRegistering ? 'Sign Up' : 'Sign In'}
                            </button>
                        </form>

                        <div className="mt-4 flex items-center justify-center">
                            <span className="text-sm text-gray-500">or</span>
                        </div>

                        <button
                            onClick={handleGoogleAuth}
                            className="w-full mt-4 px-4 py-2 rounded-full border border-gray-300 text-gray-700 font-medium cursor-pointer flex justify-center items-center gap-2 hover:bg-gray-50">
                            Continue with Google
                        </button>

                        <div className="mt-6 text-center text-sm">
                            <button 
                                onClick={() => setIsRegistering(!isRegistering)}
                                className="text-green-600 hover:underline cursor-pointer">
                                {isRegistering ? 'Already have an account? Sign in' : 'Need an account? Sign up'}
                            </button>
                        </div>
                    </div>
                </div>
            ) : (
                // Chat UI
                <div className="w-full max-w-2xl h-[90vh] bg-white rounded-xl shadow-md flex flex-col overflow-hidden">
                    <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-gray-200">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-[#3AA836] flex items-center justify-center overflow-hidden flex-shrink-0">
                                <svg viewBox="0 0 24 24" fill="white" className="h-8 w-8 mt-2.5">
                                    <circle cx="12" cy="8" r="4.5" />
                                    <path d="M4 22C4 17.5 7.5 14 12 14C16.5 14 20 17.5 20 22H4Z" />
                                </svg>
                            </div>
                            <div>
                                <div className="text-sm font-medium text-[#303030]">
                                    ChitChat {socketError && <span className="text-red-500 text-xs ml-2">({socketError})</span>}
                                </div>
                                {typers.length ? (
                                    <div className="text-xs text-gray-500">
                                        {typers.join(', ')} is typing...
                                    </div>
                                ) : (
                                    <div className="text-xs text-green-500 font-medium">Online</div>
                                )}
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="text-sm text-gray-500">
                                <span className="font-medium text-[#303030] capitalize">
                                    {currentDisplayName}
                                </span>
                            </div>
                            <button 
                                onClick={() => signOut(auth)}
                                className="text-xs text-red-500 hover:underline cursor-pointer">
                                Logout
                            </button>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-zinc-100 flex flex-col">
                        {messages.map((m) => {
                            const mine = m.sender === currentDisplayName;
                            return (
                                <div
                                    key={m.id}
                                    className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                                    <div
                                        className={`max-w-[78%] p-3 my-2 rounded-[18px] text-sm leading-5 shadow-sm ${
                                            mine
                                                ? 'bg-[#DCF8C6] text-[#303030] rounded-br-2xl'
                                                : 'bg-white text-[#303030] rounded-bl-2xl'
                                        }`}>
                                        <div className="break-words whitespace-pre-wrap">
                                            {m.text}
                                        </div>
                                        <div className="flex justify-between items-center mt-1 gap-16">
                                            <div className="text-[11px] font-bold">{m.sender}</div>
                                            <div className="text-[11px] text-gray-500 text-right">
                                                {formatTime(m.ts)}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="px-4 py-3 border-t border-gray-200 bg-white">
                        <div className="flex items-center justify-between gap-4 border border-gray-200 rounded-full">
                            <textarea
                                rows={1}
                                value={text}
                                onChange={(e) => setText(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="Type a message..."
                                className="w-full resize-none px-4 py-4 text-sm outline-none"
                            />
                            <button
                                onClick={sendMessage}
                                className="bg-green-500 text-white px-4 py-2 mr-2 rounded-full text-sm font-medium cursor-pointer">
                                Send
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
