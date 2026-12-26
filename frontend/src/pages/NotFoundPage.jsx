/**
 * Fallback 404 page matching the obsidian-dark NeuroClass design system.
 */

import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import Button from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/FormAndFeedback";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#06090F] p-6">
      <Card className="w-full max-w-md">
        <EmptyState
          icon={Compass}
          title="Page not found"
          description="The route you requested does not exist in NeuroClass."
          action={
            <Link to="/dashboard">
              <Button>Return to Dashboard</Button>
            </Link>
          }
        />
      </Card>
    </div>
  );
}
