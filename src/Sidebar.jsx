import React from 'react';
import { Hash, Plus, LogOut, Flame, X, Lock, Shield, Trash2 } from 'lucide-react';

export default function Sidebar({
    rooms,
    activeRoom,
    onSelectRoom,
    onOpenCreateModal,
    onOpenAdminModal,
    onDeleteRoom,
    profile,
    onLogout,
    isOpen,
    onClose,
}) {
    return (
        <>
            {isOpen && (
                <div onClick={onClose} className="fixed inset-0 bg-black/60 z-30 md:hidden" />
            )}

            <div
                className={`fixed md:static inset-y-0 left-0 z-40 w-64 md:w-60 bg-[#2b2d31] flex flex-col justify-between border-r border-[#1e1f22] transition-transform duration-200 ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
                    }`}
            >
                <div className="p-3 overflow-y-auto">
                    <div className="flex items-center justify-between font-extrabold text-white px-2 py-2 mb-3 border-b border-[#1e1f22]">
                        <div className="flex items-center gap-2">
                            <Flame className="w-5 h-5 text-indigo-500" />
                            <span>SQUAD HUB</span>
                        </div>
                        <button onClick={onClose} className="md:hidden text-gray-400 p-1">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {profile.is_admin && (
                        <button
                            type="button"
                            onClick={() => {
                                onOpenAdminModal();
                                onClose();
                            }}
                            className="w-full mb-3 bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 text-xs font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                            <Shield className="w-4 h-4" /> Админ-панель
                        </button>
                    )}

                    <div className="flex items-center justify-between px-2 mb-2">
                        <span className="text-xs font-bold uppercase text-gray-400">Мои комнаты</span>
                        <button
                            type="button"
                            onClick={onOpenCreateModal}
                            title="Создать комнату"
                            className="text-gray-400 hover:text-white hover:bg-[#35373c] p-1 rounded transition cursor-pointer"
                        >
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="space-y-1">
                        {rooms.map((r) => {
                            const canDelete = profile.is_admin || r.created_by === profile.id;
                            return (
                                <div
                                    key={r.id}
                                    onClick={() => {
                                        onSelectRoom(r);
                                        onClose();
                                    }}
                                    className={`w-full flex items-center justify-between px-3 py-2.5 md:py-2 rounded-md text-sm font-medium transition cursor-pointer ${activeRoom?.id === r.id ? 'bg-[#404249] text-white' : 'text-gray-400 hover:bg-[#35373c]'
                                        }`}
                                >
                                    <div className="flex items-center gap-2 min-w-0">
                                        <Hash className="w-4 h-4 shrink-0" />
                                        <span className="truncate">{r.name}</span>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0 ml-1">
                                        {r.password && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                                        {canDelete && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onDeleteRoom(r.id);
                                                }}
                                                title="Удалить комнату"
                                                className="text-gray-500 hover:text-red-400 p-0.5 transition cursor-pointer"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className="bg-[#232428] p-3 flex items-center justify-between border-t border-[#1e1f22]">
                    <div className="flex items-center gap-2 min-w-0">
                        <div
                            className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm text-white shrink-0"
                            style={{ backgroundColor: profile.avatar_color }}
                        >
                            {profile.username ? profile.username.charAt(0).toUpperCase() : '?'}
                        </div>
                        <span className="text-sm font-bold text-white truncate">{profile.username}</span>
                    </div>
                    <button
                        onClick={onLogout}
                        title="Экстренный выход"
                        className="p-2 rounded-md hover:bg-red-500/20 text-gray-400 hover:text-red-400 transition cursor-pointer"
                    >
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </>
    );
}
