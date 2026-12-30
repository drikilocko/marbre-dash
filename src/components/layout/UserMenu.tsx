import { LogOut, Moon, Settings, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { usePermission } from '@/auth/usePermission';
import { Avatar } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useUiStore } from '@/stores/ui';

export function UserMenu() {
  const { session, signOut } = useAuth();
  const navigate = useNavigate();
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const canSettings = usePermission('system.settings.view');
  if (!session) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex min-h-11 items-center gap-2 rounded-full pl-1 pr-1 transition-colors hover:bg-foreground/[0.05] xl:pr-3"
          aria-label="Mon compte"
        >
          <Avatar name={session.user.full_name} src={session.user.avatar_url} />
          <span className="hidden text-left leading-tight xl:block">
            <span className="block text-sm font-medium">{session.user.full_name}</span>
            <span className="block text-[11px] text-muted-foreground">{session.role.name}</span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="normal-case tracking-normal">
          <span className="block text-sm font-medium text-foreground">
            {session.user.full_name}
          </span>
          <span className="block text-xs font-normal text-muted-foreground">
            {session.user.email}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={toggleTheme}>
          {theme === 'dark' ? <Sun /> : <Moon />}{' '}
          {theme === 'dark' ? 'Mode clair (travertin)' : 'Mode sombre'}
        </DropdownMenuItem>
        {canSettings && (
          <DropdownMenuItem onSelect={() => navigate('/systeme/parametres')}>
            <Settings /> Paramètres
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => void signOut('manual')}>
          <LogOut /> Se déconnecter
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
