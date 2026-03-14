import { Link } from "wouter";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex items-center justify-center min-h-[80vh] flex-col text-center">
      <div className="w-24 h-24 bg-destructive/10 text-destructive rounded-full flex items-center justify-center mb-6 shadow-inner">
        <AlertCircle className="w-12 h-12" />
      </div>
      <h1 className="text-4xl font-display font-bold text-white mb-4">404 - Page Not Found</h1>
      <p className="text-muted-foreground text-lg mb-8 max-w-md">
        The route you are looking for does not exist or has been moved.
      </p>
      <Link href="/campaigns">
        <Button size="lg" className="rounded-full">Return to Dashboard</Button>
      </Link>
    </div>
  );
}
