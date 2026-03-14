import { Link, useLocation } from "wouter";
import { Mail, Settings, LayoutDashboard, PlusCircle, Activity } from "lucide-react";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const [location] = useLocation();

  const navItems = [
    { href: "/campaigns", icon: LayoutDashboard, label: "Dashboard" },
    { href: "/campaigns/new", icon: PlusCircle, label: "New Campaign" },
    { href: "/settings", icon: Settings, label: "SMTP Settings" },
  ];

  return (
    <aside className="w-64 border-r border-white/5 bg-[#09090b]/80 backdrop-blur-2xl flex flex-col h-screen sticky top-0 left-0">
      <div className="p-6 flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary to-blue-600 flex items-center justify-center shadow-lg shadow-primary/20">
          <Mail className="text-white h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display font-bold text-lg leading-tight text-white">MailStream</h1>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Pro Sender</p>
        </div>
      </div>

      <nav className="flex-1 px-4 space-y-2 mt-4">
        {navItems.map((item) => {
          const isActive = location === item.href || (item.href !== "/campaigns" && location.startsWith(item.href)) || (item.href === "/campaigns" && location === "/");
          return (
            <Link key={item.href} href={item.href} className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group",
              isActive 
                ? "bg-primary/10 text-primary" 
                : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
            )}>
              <item.icon className={cn(
                "h-5 w-5 transition-colors",
                isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
              )} />
              {item.label}
              {isActive && (
                <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary animate-pulse shadow-[0_0_8px_rgba(99,102,241,0.8)]" />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-6 border-t border-white/5">
        <div className="bg-secondary/50 rounded-xl p-4 border border-white/5 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-primary/10 blur-2xl rounded-full -mr-10 -mt-10" />
          <div className="flex items-center gap-2 mb-2">
            <Activity className="h-4 w-4 text-primary" />
            <span className="text-xs font-semibold text-foreground">System Status</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Queue</span>
            <span className="text-green-400 font-medium flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              Healthy
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
