import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import { X, Shield, ShieldOff, Ban, Trash2, Users } from 'lucide-react';

export default function AdminModal({ isOpen, onClose, rooms, onDeleteRoom }) {
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (isOpen) fetchUsers();
    }, [isOpen]);

    const fetchUsers = async () => {
        setLoading(true);
        const { data } = await supabase
            .from('profiles')
            .select('*')
            .order('created_at', { ascending: false });
        if (data) setUsers(data);
        setLoading(false);
    };

    const isOwner = (u) => u.username?.toLowerCase() === 'argon';

    const toggleAdmin = async (target) => {
        if (isOwner(target)) return alert('Нельзя снять владельца!');
        const nextState = !target.is_admin;
        await supabase.from('profiles').update({ is_admin: nextState }).eq('id', target.id);
        setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, is_admin: nextState } : u)));
    };

    const toggleBan = async (target) => {
        if (isOwner(target)) return alert('Нельзя забанить владельца!');
        const nextState = !target.is_banned;
        await supabase.from('profiles').update({ is_banned: nextState }).eq('id', target.id);
        setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, is_banned: nextState } : u)));
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
            <div className="w-full max-w-lg bg-[#2b2d31] rounded-xl p-5 border border-indigo-500/40 shadow-2xl max-h-[85vh] flex flex-col">
                <div className="flex items-center justify-between pb-3 border-b border-[#1e1f22]">
                    <div className="flex items-center gap-2 font-bold text-white">
                        <Shield className="w-5 h-5 text-indigo-400" />
                        <span>Панель владельца ({users.length} чел.)</span>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-white cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="overflow-y-auto py-3 space-y-4 flex-1">
                    <div>
                        <div className="text-xs font-bold uppercase text-gray-400 mb-2 flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" /> Зарегистрированные игроки
                        </div>
                        {loading ? (
                            <div className="text-xs text-gray-400">Загрузка списка...</div>
                        ) : (
                            <div className="space-y-2">
                                {users.map((u) => (
                                    <div key={u.id} className="bg-[#1e1f22] p-2.5 rounded-lg flex items-center justify-between gap-2 flex-wrap">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className="font-bold text-sm text-white truncate">{u.username}</span>
                                                {isOwner(u) && <span className="text-[10px] bg-amber-500 text-black px-1.5 py-0.5 rounded font-extrabold">OWNER</span>}
                                                {u.is_admin && !isOwner(u) && <span className="text-[10px] bg-indigo-600 px-1.5 py-0.5 rounded font-bold">ADMIN</span>}
                                                {u.is_banned && <span className="text-[10px] bg-red-600 px-1.5 py-0.5 rounded font-bold">BAN</span>}
                                            </div>
                                            <div className="text-[11px] text-gray-400">
                                                Рег: {new Date(u.created_at).toLocaleString('ru-RU')}
                                            </div>
                                        </div>

                                        {!isOwner(u) && (
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    onClick={() => toggleAdmin(u)}
                                                    className={`px-2 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer ${u.is_admin ? 'bg-indigo-600 text-white' : 'bg-[#2b2d31] text-indigo-300 hover:bg-indigo-600/20'
                                                        }`}
                                                >
                                                    {u.is_admin ? <ShieldOff className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
                                                    {u.is_admin ? 'Снять' : 'Админ'}
                                                </button>

                                                <button
                                                    onClick={() => toggleBan(u)}
                                                    className={`px-2 py-1.5 rounded text-xs font-bold flex items-center gap-1 cursor-pointer ${u.is_banned ? 'bg-emerald-600 text-white' : 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
                                                        }`}
                                                >
                                                    <Ban className="w-3.5 h-3.5" />
                                                    {u.is_banned ? 'Разбан' : 'Бан'}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div>
                        <div className="text-xs font-bold uppercase text-gray-400 mb-2">Управление комнатами</div>
                        <div className="space-y-1.5">
                            {rooms.map((r) => (
                                <div key={r.id} className="bg-[#1e1f22] px-3 py-2 rounded-lg flex items-center justify-between">
                                    <span className="text-sm text-gray-200 truncate">{r.name}</span>
                                    <button
                                        onClick={() => onDeleteRoom(r.id)}
                                        className="text-red-400 hover:text-red-300 p-1 cursor-pointer"
                                        title="Удалить комнату"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
