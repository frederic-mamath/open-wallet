import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient, queryClient, setupQuery } from "@/lib/api";

export const Route = createFileRoute("/login")({
  loader: () => queryClient.ensureQueryData(setupQuery),
  component: LoginPage,
});

function LoginPage() {
  const { needsOwner } = useSuspenseQuery(setupQuery).data;
  const client = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setPending(true);
    setError(undefined);
    const result = needsOwner
      ? await authClient.signUp.email({ name: String(form.get("name")), email, password })
      : await authClient.signIn.email({ email, password });
    setPending(false);
    if (result.error) {
      setError(result.error.message ?? "Couldn't reach the server. Try again.");
      return;
    }
    client.clear();
    await navigate({ to: "/" });
  }

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1>{needsOwner ? "Create the owner account" : "Sign in to Open Wallet"}</h1>
          </CardTitle>
          {needsOwner && (
            <CardDescription>
              This is the only account on this installation. Sign-up closes once it exists.
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" onSubmit={submit}>
            {needsOwner && (
              <div className="grid gap-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" name="name" autoComplete="name" required autoFocus />
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                required
                autoFocus={!needsOwner}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={needsOwner ? "new-password" : "current-password"}
                minLength={needsOwner ? 12 : undefined}
                aria-describedby={needsOwner ? "password-hint" : undefined}
                required
              />
              {needsOwner && (
                <p id="password-hint" className="text-sm text-muted-foreground">
                  At least 12 characters.
                </p>
              )}
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={pending}>
              {needsOwner ? "Create account" : "Sign in"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
