
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  useForm,
  useFormState,
  type Control,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { HumanCheck } from "@/components/human-check";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";

import { registerUser } from "@/lib/actions";
import type { OAuthProviders } from "@/lib/oauth-flags";
import {
  credentialsSchema,
  registerSchema,
  type CredentialsInput,
  type RegisterInput,
} from "@/lib/schemas/auth";

const fieldClass =
  "h-10 rounded-lg border-input bg-card px-3 text-sm shadow-none placeholder:text-muted-foreground md:text-sm";

const lines = [
  "Stories, quizzes, and audio in one reading desk.",
  "Writers file drafts. Readers keep what they finish.",
  "A calmer publication, on any screen.",
];

const spots = [
  { x: 16, y: 18, kind: "audio", tone: "poster" },
  { x: 50, y: 18, kind: "book", tone: "ink" },
  { x: 84, y: 18, kind: "pen", tone: "lemon" },
  { x: 16, y: 50, kind: "photo", tone: "ink" },
  { x: 50, y: 50, kind: "mark", tone: "ink" },
  { x: 84, y: 50, kind: "play", tone: "card" },
  { x: 16, y: 82, kind: "quote", tone: "primary" },
  { x: 50, y: 82, kind: "bookmark", tone: "ink" },
  { x: 84, y: 82, kind: "shield", tone: "poster" },
] as const;

const wires = spots.flatMap((from, index) =>
  spots.slice(index + 1).flatMap((to) => {
    const dx = Math.abs(from.x - to.x);
    const dy = Math.abs(from.y - to.y);

    return Math.max(dx, dy) > 0 && Math.max(dx, dy) <= 40
      ? [[from, to] as const]
      : [];
  }),
);

function destination(next: string | undefined) {
  if (!next || !next.startsWith("/")) return "/";

  try {
    const url = new URL(next, window.location.origin);

    if (url.origin !== window.location.origin) return "/";

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}

export function AuthStage({
  mode,
  next,
  email = "",
  oauth,
  errorCode,
}: {
  mode: "login" | "register";
  next?: string;
  email?: string;
  oauth: OAuthProviders;
  errorCode?: string;
}) {
  const router = useRouter();

  const [error, setError] = useState<string | null>(
    errorCode ? "That sign-in did not complete." : null,
  );

  const [showPassword, setShowPassword] = useState(false);
  const [line, setLine] = useState(0);
  const [remember, setRemember] = useState(true);
  const [captcha, setCaptcha] = useState("");

  const carry = next ? `?next=${encodeURIComponent(next)}` : "";

  // Login form
  const loginForm = useForm<CredentialsInput>({
    resolver: zodResolver(credentialsSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const { isSubmitting: loginSubmitting } = useFormState({
    control: loginForm.control,
  });

  // Registration form
  const registerForm = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email,
      password: "",
    },
  });

  const { isSubmitting: registerSubmitting } = useFormState({
    control: registerForm.control,
  });

  const { setValue } = loginForm;

  // Load remembered email and rotate messages
  useEffect(() => {
    const saved = window.localStorage.getItem("lumina-email");

    if (mode === "login" && saved) {
      setValue("email", saved);
    }

    const media = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );

    if (media.matches) return;

    const timer = window.setInterval(() => {
      setLine((current) => (current + 1) % lines.length);
    }, 4200);

    return () => window.clearInterval(timer);
  }, [mode, setValue]);

  // Login handler
  async function onLogin(values: CredentialsInput) {
    setError(null);

    try {
      if (remember) {
        window.localStorage.setItem("lumina-email", values.email);
      } else {
        window.localStorage.removeItem("lumina-email");
      }

      const result = await signIn("credentials", {
        ...values,
        redirect: false,
      });

      if (!result || result.error) {
        const message =
          result?.code === "rate_limited"
            ? "Too many sign-in attempts. Wait 15 minutes, or reset your password."
            : "Email or password is wrong, or the account is closed.";

        setError(message);
        toast.error(message);
        return;
      }

      router.replace(destination(next));
      router.refresh();
    } catch {
      const message = "Something went wrong. Please try again.";

      setError(message);
      toast.error(message);
    }
  }

  // Registration handler
  async function onRegister(values: RegisterInput) {
    setError(null);

    if (!captcha) {
      const message = "Please complete the human verification.";

      setError(message);
      toast.error(message);
      return;
    }

    try {
      const created = await registerUser({
        ...values,
        captcha,
      });

      if (!created.ok) {
        setError(created.error);
        toast.error(created.error);
        return;
      }

      const result = await signIn("credentials", {
        email: values.email,
        password: values.password,
        redirect: false,
      });

      if (!result || result.error) {
        toast.success("Account created successfully. Please sign in.");

        router.replace("/login");
        router.refresh();

        return;
      }

      toast.success("Welcome to Lumina!");

      router.replace(destination(next || "/dashboard"));
      router.refresh();
    } catch {
      const message = "Registration failed. Please try again.";

      setError(message);
      toast.error(message);
    }
  }

  // OAuth handler
  function startOAuth(provider: "google" | "github") {
    if (!oauth[provider]) {
      toast.error(
        `Add AUTH_${provider.toUpperCase()}_ID and AUTH_${provider.toUpperCase()}_SECRET in .env to turn this on.`,
      );

      return;
    }

    void signIn(provider, {
      callbackUrl:
        mode === "register" && !next
          ? "/dashboard"
          : destination(next),
    }).catch(() => {
      toast.error("Authentication failed. Please try again.");
    });
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-muted px-3 py-4 sm:px-6 sm:py-8">
      <div className="grid w-full max-w-6xl animate-in overflow-hidden rounded-[1.75rem] border border-foreground/10 bg-card shadow-[0_30px_80px_-36px_rgba(42,36,28,0.35)] duration-700 fade-in lg:min-h-[720px] lg:grid-cols-2">

        {/* Left panel */}
        <div className="flex flex-col px-5 py-6 sm:px-10 sm:py-8">

          {/* Base UI uses render instead of asChild */}
          <Button
  nativeButton={false}
  render={<Link href="/" />}
  variant="ghost"
  size="sm"
  className="self-start rounded-full text-muted-foreground"
>
  <ArrowLeft />
  Back to Lumina
</Button>

          <div className="mx-auto my-auto w-full max-w-sm py-6">
            <div className="flex justify-center">
              <Link
                href="/"
                aria-label="Lumina home"
                className="rounded-xl transition-transform outline-none hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <LogoMark className="size-10" />
              </Link>
            </div>

            <h1 className="mt-6 text-center font-sans text-3xl font-bold tracking-tight">
              {mode === "login"
                ? "Welcome to Lumina"
                : "Create your account"}
            </h1>

            <p className="mt-2 text-center text-sm text-muted-foreground">
              {mode === "login"
                ? "Sign in with Google, GitHub, or your email."
                : "New accounts join as readers. An editor can open the writer desk later."}
            </p>

            {/* OAuth buttons */}
            <div className="mt-7 space-y-2">
              <OAuthButton
                label="Google"
                ready={oauth.google}
                onClick={() => startOAuth("google")}
              >
                <GoogleMark />
              </OAuthButton>

              <OAuthButton
                label="GitHub"
                ready={oauth.github}
                onClick={() => startOAuth("github")}
              >
                <GitHubMark />
              </OAuthButton>
            </div>

            <div className="my-5 flex items-center gap-3 text-xs tracking-wide text-muted-foreground uppercase">
              <span className="h-px flex-1 bg-foreground/10" />
              or
              <span className="h-px flex-1 bg-foreground/10" />
            </div>

            {/* Login form */}
            {mode === "login" ? (
              <Form {...loginForm}>
                <form
                  onSubmit={loginForm.handleSubmit(onLogin)}
                  className="space-y-4"
                >
                  <Field
                    label="Email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@lumina.dev"
                    control={loginForm.control}
                  />

                  <PasswordField
                    show={showPassword}
                    onToggle={() =>
                      setShowPassword((current) => !current)
                    }
                    control={loginForm.control}
                    placeholder="••••••••"
                  />

                  {error ? <FormError>{error}</FormError> : null}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Checkbox
                        checked={remember}
                        onCheckedChange={(value) =>
                          setRemember(value === true)
                        }
                      />
                      Remember email
                    </label>

                    <Link
                      href="/forgot-password"
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>

                  <Button
                    type="submit"
                    className="h-10 w-full rounded-lg bg-foreground text-sm font-medium text-background shadow-none hover:bg-foreground/85"
                    disabled={loginSubmitting}
                  >
                    {loginSubmitting ? "Signing in..." : "Continue"}
                  </Button>
                </form>
              </Form>
            ) : (
              /* Registration form */
              <Form {...registerForm}>
                <form
                  onSubmit={registerForm.handleSubmit(onRegister)}
                  className="space-y-4"
                >
                  <Field
                    label="Name"
                    name="name"
                    autoComplete="name"
                    placeholder="Your name"
                    control={registerForm.control}
                  />

                  <Field
                    label="Email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@lumina.dev"
                    control={registerForm.control}
                  />

                  <PasswordField
                    show={showPassword}
                    onToggle={() =>
                      setShowPassword((current) => !current)
                    }
                    control={registerForm.control}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    hint="Use 8 or more characters."
                  />

                  <HumanCheck onToken={setCaptcha} />

                  {error ? <FormError>{error}</FormError> : null}

                  <Button
                    type="submit"
                    className="h-10 w-full rounded-lg bg-foreground text-sm font-medium text-background shadow-none hover:bg-foreground/85"
                    disabled={registerSubmitting}
                  >
                    {registerSubmitting
                      ? "Creating account..."
                      : "Create account"}
                  </Button>
                </form>
              </Form>
            )}

            {/* Switch login/register */}
            <p className="mt-4 text-center text-sm text-muted-foreground">
              {mode === "login" ? (
                <>
                  New here?{" "}
                  <Link
                    href={`/register${carry}`}
                    className="font-medium text-primary hover:underline"
                  >
                    Create an account
                  </Link>
                </>
              ) : (
                <>
                  Already reading?{" "}
                  <Link
                    href={`/login${carry}`}
                    className="font-medium text-primary hover:underline"
                  >
                    Sign in
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Right panel */}
        <aside className="relative hidden flex-col bg-muted/40 px-6 py-8 sm:px-10 sm:py-10 lg:flex">
          <div className="text-center">
            <h2 className="font-sans text-2xl font-bold tracking-tight sm:text-[1.7rem]">
              Read, write, and keep.
            </h2>

            <p
              key={line}
              className="mt-2 animate-in text-sm text-muted-foreground duration-500 fade-in"
            >
              {lines[line]}
            </p>
          </div>

          <div className="flex flex-1 items-center justify-center py-8">
            <AuthMesh />
          </div>

          <div className="flex justify-center gap-2">
            {lines.map((item, index) => (
              <button
                key={item}
                type="button"
                aria-label={`Show line ${index + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  index === line
                    ? "w-6 bg-primary"
                    : "w-3 bg-foreground/20"
                }`}
                onClick={() => setLine(index)}
              />
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

// Auth illustration
function AuthMesh() {
  return (
    <div
      className="relative mx-auto aspect-square w-full max-w-sm"
      aria-hidden
    >
      <svg
        className="absolute inset-0 size-full"
        viewBox="0 0 100 100"
      >
        {wires.map(([from, to], index) => (
          <g key={`${from.kind}-${to.kind}`}>
            <line
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              className="stroke-foreground/25"
              strokeWidth="0.35"
              strokeDasharray="0.8 1.1"
            />

            <line
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              className="stroke-primary motion-safe:animate-[auth-dash_1.8s_linear_infinite]"
              strokeWidth="0.9"
              strokeLinecap="round"
              strokeDasharray="4 28"
              style={{
                animationDelay: `${index * 0.12}s`,
              }}
            />
          </g>
        ))}
      </svg>

      {spots.map((spot) => (
        <div
          key={spot.kind}
          className="absolute"
          style={{
            left: `${spot.x}%`,
            top: `${spot.y}%`,
          }}
        >
          {spot.kind === "mark" ? (
            <LogoMark className="size-14 -translate-x-1/2 -translate-y-1/2 drop-shadow-sm" />
          ) : (
            <span
              className={`grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-xl border border-foreground/10 shadow-sm ${toneClass(
                spot.tone,
              )}`}
            >
              <Mark kind={spot.kind} />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

// Logo
export function LogoMark({
  className,
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      aria-hidden
    >
      <rect
        width="32"
        height="32"
        rx="9"
        className="fill-foreground"
      />

      <path
        d="M8.4 7h5.4v12h8.8v5H8.4V7z"
        className="fill-background"
      />

      <circle
        cx="25.6"
        cy="22.1"
        r="2.15"
        className="fill-primary"
      />
    </svg>
  );
}

// Illustration icons
function Mark({
  kind,
}: {
  kind: Exclude<
    (typeof spots)[number]["kind"],
    "mark"
  >;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {kind === "book" && (
        <path d="M4 6.2c2.2-.9 4.4-.9 6.5 0V18c-2.1-.9-4.3-.9-6.5 0V6.2Zm9.5 0c2.1-.9 4.3-.9 6.5 0V18c-2.1-.9-4.3-.9-6.5 0V6.2ZM10.5 6.2V18" />
      )}

      {kind === "pen" && (
        <path d="M14.2 4.2 19.8 9.8 8.5 21.1 3 21.9 3.8 16.4 14.2 4.2ZM13 5.4l5.6 5.6" />
      )}

      {kind === "audio" && (
        <path d="M9 18.2a2.4 2.4 0 1 1 0-4.8 2.4 2.4 0 0 1 0 4.8ZM11.2 7.2v8.4M11.2 7.2 18.5 5v8.2M18.5 13.2a2.4 2.4 0 1 1 0-4.8" />
      )}

      {kind === "play" && (
        <path
          d="M8 5.5v13l11-6.5L8 5.5Z"
          fill="currentColor"
          stroke="none"
        />
      )}

      {kind === "bookmark" && (
        <path d="M7 4.2h10V20l-5-2.8L7 20V4.2Z" />
      )}

      {kind === "quote" && (
        <path
          d="M8.2 7.2c-2.4 1-3.6 2.8-3.6 5.4V17h4.4v-4.2H7c.2-1.2.9-2.1 2.2-2.8l-1-2.8Zm8 0c-2.4 1-3.6 2.8-3.6 5.4V17H17v-4.2h-1.8c.2-1.2.9-2.1 2.2-2.8l-1.2-2.8Z"
          fill="currentColor"
          stroke="none"
        />
      )}

      {kind === "photo" && (
        <path d="M4 6.5h16v11H4v-11Zm0 8 3.8-3.2 2.8 2.2 2.6-3.4L20 14.5" />
      )}

      {kind === "shield" && (
        <path d="M12 3.6 19 6.4v5.6c0 3.6-2.8 6-7 7.4-4.2-1.4-7-3.8-7-7.4V6.4L12 3.6Z" />
      )}
    </svg>
  );
}

// Illustration colors
function toneClass(
  tone: (typeof spots)[number]["tone"],
) {
  if (tone === "poster")
    return "bg-poster text-[oklch(0.975_0.016_95)]";

  if (tone === "lemon")
    return "bg-lemon text-[oklch(0.22_0.02_55)]";

  if (tone === "primary")
    return "bg-primary text-primary-foreground";

  if (tone === "ink")
    return "bg-foreground text-background";

  return "bg-card text-foreground";
}

// Error message
function FormError({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <p className="flex items-center gap-2 text-sm text-destructive">
      <span className="grid size-4 shrink-0 place-items-center rounded-full bg-destructive text-[10px] font-bold text-white">
        !
      </span>

      {children}
    </p>
  );
}

// Reusable form field
function Field<T extends FieldValues>({
  label,
  name,
  type = "text",
  autoComplete,
  placeholder,
  control,
}: {
  label: string;
  name: FieldPath<T>;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  control: Control<T>;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel className="text-sm font-medium">
            {label}
          </FormLabel>

          <FormControl>
            <Input
              {...field}
              type={type}
              autoComplete={autoComplete}
              placeholder={placeholder}
              className={fieldClass}
            />
          </FormControl>

          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// Reusable password field
function PasswordField<T extends FieldValues>({
  show,
  onToggle,
  control,
  autoComplete = "current-password",
  placeholder = "••••••••",
  hint,
}: {
  show: boolean;
  onToggle: () => void;
  control: Control<T>;
  autoComplete?: string;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <FormField
      control={control}
      name={"password" as FieldPath<T>}
      render={({ field }) => (
        <FormItem>
          <FormLabel className="text-sm font-medium">
            Password
          </FormLabel>

          <div className="relative">
            <FormControl>
              <Input
                {...field}
                type={show ? "text" : "password"}
                autoComplete={autoComplete}
                placeholder={placeholder}
                className={`${fieldClass} pr-10`}
              />
            </FormControl>

            <button
              type="button"
              className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-muted-foreground"
              aria-label={
                show ? "Hide password" : "Show password"
              }
              onClick={onToggle}
            >
              {show ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>

          {hint ? (
            <p className="text-xs text-muted-foreground">
              {hint}
            </p>
          ) : null}

          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// OAuth button
function OAuthButton({
  label,
  ready,
  onClick,
  children,
}: {
  label: string;
  ready: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative flex h-10 w-full cursor-pointer items-center justify-center rounded-lg border border-input bg-card text-sm font-medium text-foreground transition hover:bg-muted"
      title={
        ready
          ? `Continue with ${label}`
          : `${label} is off until its keys are set`
      }
    >
      <span className="absolute left-3 grid size-5 place-items-center">
        {children}
      </span>

      Continue with {label}
    </button>
  );
}

// Google icon
function GoogleMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4"
      aria-hidden
    >
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"
      />

      <path
        fill="#34A853"
        d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1C3.4 21.3 7.4 24 12 24z"
      />

      <path
        fill="#FBBC05"
        d="M5.4 14.4A7.2 7.2 0 0 1 5 12c0-.8.1-1.6.4-2.4V6.5H1.4A12 12 0 0 0 0 12c0 1.9.5 3.8 1.4 5.5l4-3.1z"
      />

      <path
        fill="#EA4335"
        d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4C17.9 1.1 15.2 0 12 0 7.4 0 3.4 2.7 1.4 6.5l4 3.1C6.3 6.8 8.9 4.8 12 4.8z"
      />
    </svg>
  );
}

// GitHub icon
function GitHubMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4 fill-current"
      aria-hidden
    >
      <path d="M12 2C6.5 2 2 6.6 2 12.2c0 4.5 2.9 8.3 6.9 9.6.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.2-3.4-1.2-.4-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.4 9.4 0 0 1 5 0c2-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7 1 .7 2v2.9c0 .3.2.6.7.5A10.2 10.2 0 0 0 22 12.2C22 6.6 17.5 2 12 2z" />
    </svg>
  );
}
