import Image from "next/image";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-50 px-4">
      <div className="mb-8 text-center">
        <Image
          src="/fiscerto-logo.svg"
          alt="Fiscerto"
          width={200}
          height={81}
          className="object-contain mx-auto"
          priority
        />
        <p className="text-sm text-muted-foreground mt-2 font-medium tracking-wide uppercase">
          Seu hub de contabilidade
        </p>
      </div>
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
