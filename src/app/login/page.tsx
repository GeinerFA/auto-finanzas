import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="flex min-h-[80dvh] flex-col justify-center">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex size-16 items-center justify-center rounded-2xl bg-brand text-3xl font-bold text-brand-ink">
          ₡
        </div>
        <h1 className="text-2xl font-bold">Auto Finanzas</h1>
        <p className="text-sm text-muted">Tu presupuesto quincenal</p>
      </div>
      <div className="card">
        <LoginForm next={next} />
      </div>
    </div>
  );
}
