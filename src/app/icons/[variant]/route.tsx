import { renderIcon } from "@/lib/icon";

export const dynamic = "force-static";

export function generateStaticParams() {
  return [{ variant: "192" }, { variant: "512" }, { variant: "maskable" }];
}

export async function GET(_req: Request, { params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  if (variant === "maskable") return renderIcon(512, { pad: 80 });
  if (variant === "192") return renderIcon(192, { rounded: true });
  return renderIcon(512, { rounded: true });
}
