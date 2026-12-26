import { createRoot } from "react-dom/client";
import { useState } from "react";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { ArrowRight, Cloud, Play, FileText, Image, Music2 } from "lucide-react";
import { api, client, problem, refresh, type Workspace } from "./client";
import Drive from "./Drive";
import "@fontsource-variable/inter";
import "./style.css";

import { Brand } from "./Brand";
function Auth() {
  const [recover, setRecover] = useState(false),
    [info, setInfo] = useState("");
  const [signup, setSignup] = useState(false),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const config = useQuery({
    queryKey: ["config"],
    queryFn: async () => (await api.get("/config")).data,
  });
  async function submit(form?: FormData) {
    setPending(true);
    setError("");
    try {
      await api.post(
        "/auth/" +
          (!form
            ? "demo"
            : recover
              ? "recover"
              : signup
                ? "register"
                : "login"),
        form ? Object.fromEntries(form) : {},
      );
      if (recover && form) {
        setRecover(false);
        setInfo("Password updated. Sign in with your new password.");
        return;
      }
      await refresh();
    } catch (e) {
      setError(problem(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="welcome">
      <section className="intro">
        <Brand />
        <div className="pitch">
          <h1>
            All your files.
            <br />
            <em>One quiet space.</em>
          </h1>
          <p>
            Keep your projects organized, share a file for a day or a month, and
            recover anything you move to the bin.
          </p>
        </div>
        <div className="art" aria-hidden>
          <div className="orbit" />
          <div className="orbit two" />
          <div className="paper one">
            <FileText />
          </div>
          <div className="paper mid">
            <Image />
          </div>
          <div className="paper end">
            <Music2 />
          </div>
          <div className="pocket">
            <Cloud size={62} />
          </div>
        </div>
      </section>
      <section className="signin">
        <div>
          <Brand />
          <h2>
            {recover
              ? "Reset password"
              : signup
                ? "Create your account"
                : "Welcome back"}
          </h2>
          <p>
            {recover
              ? "Use the single-use code you saved in Settings."
              : signup
                ? "Start with 500 MB of personal storage."
                : "Sign in to your Mini Drive workspace."}
          </p>
          <form
            key={recover ? "reset" : signup ? "signup" : "login"}
            onSubmit={(e) => {
              e.preventDefault();
              submit(new FormData(e.currentTarget));
            }}
          >
            {signup && (
              <label>
                Full name
                <input
                  name="name"
                  required
                  autoComplete="name"
                  maxLength={60}
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
              />
            </label>
            {recover && (
              <label>
                Recovery code
                <input name="code" required autoComplete="off" />
              </label>
            )}
            <label>
              {recover ? "New password" : "Password"}
              <input
                name="password"
                type="password"
                minLength={8}
                required
                autoComplete={
                  signup || recover ? "new-password" : "current-password"
                }
                placeholder="At least 8 characters"
              />
            </label>
            {!recover && !signup && (
              <label className="flex items-center gap-2">
                <input type="checkbox" name="remember" />
                Remember me for 7 days
              </label>
            )}
            {info && !recover && !signup && <p>{info}</p>}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={pending}>
              {recover
                ? "Reset password"
                : signup
                  ? "Create account"
                  : "Sign in"}
              <ArrowRight />
            </button>
          </form>
          {!recover && config.data?.demo && (
            <button
              className="outline demo"
              disabled={pending}
              onClick={() => submit()}
            >
              <Play />
              Explore demo workspace
            </button>
          )}
          {!signup && (
            <p className="text-center">
              <button
                className="link"
                onClick={() => {
                  setRecover(!recover);
                  setError("");
                  setInfo("");
                }}
              >
                {recover ? "Back to sign in" : "Forgot password?"}
              </button>
            </p>
          )}
          {!recover && (
            <p className="text-center">
              {signup ? "Already registered?" : "New to Mini Drive?"}{" "}
              <button
                className="link"
                onClick={() => {
                  setSignup(!signup);
                  setError("");
                }}
              >
                {signup ? "Sign in" : "Create account"}
              </button>
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
function App() {
  const ws = useQuery({
    queryKey: ["workspace"],
    queryFn: async () => {
      const r = await api.get<Workspace>("/workspace", {
        validateStatus: (s) => s === 200 || s === 401,
      });
      return r.status === 401 ? null : r.data;
    },
  });
  if (ws.isPending)
    return (
      <div className="splash">
        <Brand />
        Opening your workspace…
      </div>
    );
  if (ws.isError)
    return (
      <div className="splash">
        <Brand />
        Workspace unavailable.
        <button className="primary" onClick={() => ws.refetch()}>
          Retry
        </button>
      </div>
    );
  return ws.data ? <Drive key={ws.data.user.id} data={ws.data} /> : <Auth />;
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <App />
  </QueryClientProvider>,
);
