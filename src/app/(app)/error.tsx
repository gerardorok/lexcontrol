"use client";
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
      <h1 className="text-lg font-semibold">Ocurrió un error</h1>
      <p className="mt-2 text-sm text-slate-500">No fue posible cargar esta sección. Si el problema persiste, contacte al administrador{error.digest ? ` (ref. ${error.digest})` : ""}.</p>
      <button onClick={reset} className="mt-6 rounded-lg bg-navy-700 px-4 py-2 text-sm text-white">Reintentar</button>
    </div>
  );
}
