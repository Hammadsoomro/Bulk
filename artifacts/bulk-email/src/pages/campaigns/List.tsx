import { Link } from "wouter";
import { useListCampaigns, useDeleteCampaign } from "@workspace/api-client-react";
import { format } from "date-fns";
import { Play, Pause, Trash2, Plus, ArrowRight, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumber, cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

export function CampaignList() {
  const { data: campaigns = [], isLoading } = useListCampaigns();
  const deleteMutation = useDeleteCampaign();
  const queryClient = useQueryClient();

  const handleDelete = async (id: number) => {
    if (confirm("Are you sure you want to delete this campaign?")) {
      try {
        await deleteMutation.mutateAsync({ id });
        queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      } catch (error) {
        console.error("Failed to delete campaign", error);
        alert("Failed to delete campaign. Please try again.");
      }
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "sending": return "bg-blue-500/10 text-blue-400 border-blue-500/20";
      case "completed": return "bg-green-500/10 text-green-400 border-green-500/20";
      case "paused": return "bg-yellow-500/10 text-yellow-400 border-yellow-500/20";
      case "failed": return "bg-red-500/10 text-red-400 border-red-500/20";
      default: return "bg-zinc-500/10 text-zinc-400 border-zinc-500/20";
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-white mb-2">Campaigns</h1>
          <p className="text-muted-foreground">Manage and track your high-volume email broadcasts.</p>
        </div>
        <Link href="/campaigns/new">
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            Create Campaign
          </Button>
        </Link>
      </div>

      {!campaigns?.length ? (
        <div className="glass-panel rounded-3xl p-12 text-center flex flex-col items-center justify-center border-dashed">
          <div className="w-24 h-24 bg-secondary rounded-full flex items-center justify-center mb-6 shadow-inner">
            <BarChart3 className="h-10 w-10 text-muted-foreground" />
          </div>
          <h3 className="text-xl font-bold text-white mb-2">No campaigns yet</h3>
          <p className="text-muted-foreground max-w-md mx-auto mb-8">
            You haven't created any email campaigns. Create your first campaign to start reaching your audience at scale.
          </p>
          <Link href="/campaigns/new">
            <Button size="lg" className="rounded-full">Get Started</Button>
          </Link>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden border border-white/5">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/5 bg-white/[0.02]">
                  <th className="px-6 py-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">Name</th>
                  <th className="px-6 py-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">Status</th>
                  <th className="px-6 py-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">Progress</th>
                  <th className="px-6 py-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">Created</th>
                  <th className="px-6 py-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.02] transition-colors group">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-white mb-1">{c.name}</p>
                      <p className="text-sm text-muted-foreground truncate max-w-[250px]">{c.subject}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className={cn("px-2.5 py-1 rounded-full text-xs font-medium border uppercase tracking-wider inline-flex items-center gap-1.5", getStatusColor(c.status))}>
                        {c.status === 'sending' && <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />}
                        {c.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3 max-w-[150px]">
                        <div className="flex-1 h-2 bg-secondary rounded-full overflow-hidden">
                          <div
                            className={cn("h-full rounded-full transition-all duration-500", c.status === 'failed' ? 'bg-destructive' : 'bg-primary')}
                            style={{ width: `${Number(c.totalRecipients) > 0 ? (Number(c.sentCount) / Number(c.totalRecipients)) * 100 : 0}%` }}
                          />
                        </div>
                        <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                          {formatNumber(Number(c.sentCount))} / {formatNumber(Number(c.totalRecipients))}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-muted-foreground">
                      {format(new Date(String(c.createdAt)), 'MMM d, yyyy')}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Link href={`/campaigns/${c.id}`}>
                          <Button variant="ghost" size="sm" className="h-8 gap-1 text-primary hover:text-primary">
                            Manage
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleDelete(c.id)}
                          disabled={deleteMutation.isPending}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
