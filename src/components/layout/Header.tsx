import { FileText, Sparkles } from 'lucide-react';
import UserMenu, { GuestMenu } from './UserMenu';
import type { User } from '../../types';

interface HeaderProps {
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onSettings: () => void;
}

export default function Header({ user, onSignIn, onSignOut, onSettings }: HeaderProps) {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Logo */}
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 bg-gradient-to-br from-brand-500 to-brand-700 rounded-lg flex items-center justify-center shadow-sm">
            <FileText className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-lg font-bold text-slate-900">PDF SmartFill</span>
            <span className="ml-1 text-lg font-bold text-brand-600">AI</span>
          </div>
          <div className="hidden sm:flex items-center gap-1 ml-2 px-2 py-0.5 bg-brand-50 rounded-full">
            <Sparkles className="w-3 h-3 text-brand-500" />
            <span className="text-xs text-brand-600 font-medium">Powered by Gemini</span>
          </div>
        </div>

        {/* Right side */}
        <div className="flex items-center gap-3">
          {user ? (
            <UserMenu user={user} onSignOut={onSignOut} onSettings={onSettings} />
          ) : (
            <GuestMenu onSignIn={onSignIn} />
          )}
        </div>
      </div>
    </header>
  );
}
