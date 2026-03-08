import { redirect } from "next/navigation";

/**
 * Root route — immediately redirects to the dashboard.
 * AuthGuard on /dashboard will handle the /login redirect
 * if the user is not signed in.
 */
export default function RootPage() {
  redirect("/dashboard");
}
