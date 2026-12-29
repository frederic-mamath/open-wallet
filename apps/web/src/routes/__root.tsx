import { createRootRoute, Outlet } from "@tanstack/react-router";

export const Route = createRootRoute({
  component: Outlet,
  errorComponent: ({ error }) => (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-lg font-semibold">Open Wallet couldn't load this page</h1>
      <p className="mt-2 text-muted-foreground">
        {error instanceof Error ? error.message : "Unknown error"}
      </p>
    </main>
  ),
  notFoundComponent: () => (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-lg font-semibold">Page not found</h1>
      <a className="mt-2 inline-block text-primary underline" href="/">
        Go to your accounts
      </a>
    </main>
  ),
});
