import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/api";

/** Layout for every page that requires signing in. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    const { data, error } = await authClient.getSession();
    if (error) throw new Error("The server isn't responding. Check that it is running.");
    if (!data) throw redirect({ to: "/login" });
  },
  component: AppLayout,
});

const linkClass =
  "py-1 text-muted-foreground hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground";

function AppLayout() {
  const client = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await authClient.signOut();
    client.clear();
    await navigate({ to: "/login" });
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="font-semibold text-primary">Open Wallet</span>
        <Button variant="ghost" className="ml-auto sm:order-last" onClick={signOut}>
          Sign out
        </Button>
        <nav
          aria-label="Main"
          className="flex w-full flex-wrap gap-x-4 text-sm sm:w-auto sm:gap-x-5 sm:text-base"
        >
          <Link to="/" className={linkClass}>
            Budget
          </Link>
          <Link to="/income" className={linkClass}>
            Income
          </Link>
          <Link to="/subscriptions" className={linkClass}>
            Subscriptions
          </Link>
          <Link to="/transactions" className={linkClass}>
            Transactions
          </Link>
          <Link to="/accounts" className={linkClass}>
            Accounts
          </Link>
          <Link to="/data" className={linkClass}>
            Data
          </Link>
        </nav>
      </header>
      <main className="mt-8">
        <Outlet />
      </main>
    </div>
  );
}
