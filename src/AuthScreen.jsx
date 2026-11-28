import React, { useState } from 'react';
import { supabase } from './supabaseClient';
import { Flame } from 'lucide-react';

export default function AuthScreen({ onSuccess }) {
    const [authMode, setAuthMode] = useState('login');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [authError, setAuthError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const ensureProfile = async (user, rawNick) => {
        const { data: existing } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .maybeSingle();

        if (!existing) {
            const colors = ['#5865F2', '#23A559', '#F0B232', '#F23F43', '#EB459E'];
            const randomColor = colors[Math.floor(Math.random() * colors.length)];
            const { error } = await supabase.from('profiles').insert([
                { id: user.id, username: rawNick.trim(), avatar_color: randomColor }
            ]);
            if (error) {
                setAuthError('Ошибка профиля: ' + error.message);
                return false;
            }
        }
        return true;
    };

    const handleAuth = async (e) => {
        e.preventDefault();
        setAuthError('');
        const cleanNick = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
        if (cleanNick.length < 3) {
            setAuthError('Минимум 3 символа (латиница, цифры или _)');
            return;
        }

        setSubmitting(true);
        const fakeEmail = `${cleanNick}@gmail.com`;

        if (authMode === 'register') {
            const { data, error } = await supabase.auth.signUp({
                email: fakeEmail,
                password: password,
            });
            if (error) {
                setAuthError(error.message);
                setSubmitting(false);
                return;
            }
            if (data?.user) {
                const ok = await ensureProfile(data.user, username);
                if (ok) onSuccess(data.user);
            }
        } else {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: fakeEmail,
                password: password,
            });
            if (error) {
                setAuthError('Неверный ник или пароль');
                setSubmitting(false);
                return;
            }
            if (data?.user) {
                const ok = await ensureProfile(data.user, username);
                if (ok) onSuccess(data.user);
            }
        }
        setSubmitting(false);
    };

    return (
        <div className="min-h-screen bg-[#111214] text-gray-100 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-[#1e1f22] rounded-2xl p-8 shadow-2xl border border-gray-800">
                <div className="flex items-center justify-center gap-2 mb-6">
                    <Flame className="w-8 h-8 text-indigo-500" />
                    <h1 className="text-2xl font-extrabold text-white">SQUAD VOICE</h1>
                </div>

                <div className="flex bg-[#111214] p-1 rounded-lg mb-6">
                    <button
                        type="button"
                        onClick={() => { setAuthMode('login'); setAuthError(''); }}
                        className={`flex-1 py-2 text-sm font-semibold rounded-md transition cursor-pointer ${authMode === 'login' ? 'bg-indigo-600 text-white' : 'text-gray-400'
                            }`}
                    >
                        Вход
                    </button>
                    <button
                        type="button"
                        onClick={() => { setAuthMode('register'); setAuthError(''); }}
                        className={`flex-1 py-2 text-sm font-semibold rounded-md transition cursor-pointer ${authMode === 'register' ? 'bg-indigo-600 text-white' : 'text-gray-400'
                            }`}
                    >
                        Регистрация
                    </button>
                </div>

                <form onSubmit={handleAuth} className="space-y-4">
                    <input
                        type="text"
                        required
                        placeholder="Никнейм (латиница)"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full bg-[#111214] border border-gray-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-indigo-500"
                    />
                    <input
                        type="password"
                        required
                        minLength={6}
                        placeholder="Пароль (от 6 символов)"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-[#111214] border border-gray-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-indigo-500"
                    />

                    {authError && (
                        <div className="text-red-400 text-sm bg-red-500/10 p-3 rounded-lg">
                            {authError}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-lg transition cursor-pointer"
                    >
                        {submitting ? 'Загрузка...' : authMode === 'login' ? 'Войти в сквад' : 'Создать аккаунт'}
                    </button>
                </form>
            </div>
        </div>
    );
}
