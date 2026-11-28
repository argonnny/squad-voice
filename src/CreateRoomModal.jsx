import React, { useState } from 'react';
import { X, Lock, Unlock } from 'lucide-react';

export default function CreateRoomModal({ isOpen, onClose, onCreate }) {
    const [name, setName] = useState('');
    const [hasPassword, setHasPassword] = useState(false);
    const [password, setPassword] = useState('');

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onCreate({
            name: name.trim(),
            password: hasPassword && password.trim() ? password.trim() : null,
        });
        setName('');
        setPassword('');
        setHasPassword(false);
        onClose();
    };

    return (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-[#2b2d31] rounded-xl p-5 border border-[#1e1f22] shadow-2xl">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="font-bold text-white text-base">Создать комнату</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-white cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-xs font-bold uppercase text-gray-400 mb-1">
                            Название комнаты
                        </label>
                        <input
                            type="text"
                            required
                            autoFocus
                            placeholder="Например: CS2 Сквад"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full bg-[#1e1f22] text-white text-sm px-3 py-2.5 rounded-lg border border-gray-700 focus:border-indigo-500 focus:outline-none"
                        />
                    </div>

                    <div className="flex items-center justify-between bg-[#1e1f22] p-3 rounded-lg">
                        <div className="flex items-center gap-2 text-sm text-gray-200">
                            {hasPassword ? <Lock className="w-4 h-4 text-amber-400" /> : <Unlock className="w-4 h-4 text-emerald-400" />}
                            <span>Закрыть паролем</span>
                        </div>
                        <input
                            type="checkbox"
                            checked={hasPassword}
                            onChange={(e) => setHasPassword(e.target.checked)}
                            className="w-4 h-4 accent-indigo-600 cursor-pointer"
                        />
                    </div>

                    {hasPassword && (
                        <div>
                            <input
                                type="text"
                                required
                                placeholder="Придумай пароль..."
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full bg-[#1e1f22] text-white text-sm px-3 py-2.5 rounded-lg border border-amber-500/40 focus:outline-none"
                            />
                        </div>
                    )}

                    <div className="flex gap-2 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-gray-300 hover:bg-[#35373c] cursor-pointer"
                        >
                            Отмена
                        </button>
                        <button
                            type="submit"
                            className="flex-1 py-2.5 rounded-lg text-sm font-bold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                        >
                            Создать
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
