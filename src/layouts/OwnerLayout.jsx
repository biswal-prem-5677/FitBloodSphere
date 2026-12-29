import { Link, NavLink, Outlet } from 'react-router-dom';
import { useOwnerLayoutData } from '@/hooks/useOwnerLayoutData';
import { APP_CONFIG } from '@/config/app.config';
import { cn } from '@/lib/utils';
import ApperIcon from '@/components/ApperIcon';
import UserMenu from '@/components/UserMenu';
import { ErrorBoundary } from '@/components/ui/error-boundary';

export default function OwnerLayout() {
  const { user, logout, homeRoute, navItems, navGroups, initials, displayName, counts } = useOwnerLayoutData();
  const grouped = navGroups.length ? navGroups : [{ label: null, items: navItems }];

  const nav = grouped.map((group, index) => (
    <div key={group.label ?? `group-${index}`} className="flex items-center gap-1">
      {group.items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className={({ isActive }) => cn(
            'flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition-colors',
            isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
          )}
        >
          <ApperIcon name={item.icon ?? 'Circle'} size={16} />
          <span>{item.label}</span>
          {counts[item.to] != null && <span className="text-xs opacity-70">{counts[item.to]}</span>}
        </NavLink>
      ))}
    </div>
  ));

  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-5 px-4 md:px-8">
          <Link to={homeRoute} className="flex shrink-0 items-center gap-2 font-heading text-xl font-bold tracking-tight">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
              <ApperIcon name="Activity" size={20} />
            </span>
            {APP_CONFIG.name}<span className="text-primary">.</span>
          </Link>
          <div className="ml-auto">
            <UserMenu user={user} initials={initials} displayName={displayName} logout={logout} />
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-3 md:px-8">
          {nav}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-7 md:px-8 md:py-10">
        <ErrorBoundary><Outlet /></ErrorBoundary>
      </main>
      <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-muted-foreground md:px-8">
        FitBloodSphere · Build consistency, not pressure.
      </footer>
    </div>
  );
}
