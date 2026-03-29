"use client"

import { Navigation } from "@/components/navigation"

const HEX_APP_URL = process.env.NEXT_PUBLIC_HEX_APP_URL ?? "https://app.hex.tech/019d3775-c0a1-700d-8635-53b17531662a/app/032qCqqyoiPDwMpBeipGqh/latest"

export default function GlobalStatsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navigation />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold">Humanity vs. AI: Global Analytics</h1>
          <p className="mt-2 text-muted-foreground">
            Powered by Hex. Analyzing human emotional resilience (Hume) and debate success rates across all players.
          </p>
        </div>

        {HEX_APP_URL ? (
          <div className="w-full rounded-xl overflow-hidden border border-border bg-card">
            <iframe
              src={HEX_APP_URL}
              width="100%"
              height="800"
              style={{ border: "none" }}
              allow="clipboard-write"
              sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
            />
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card p-12 text-center">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-secondary">
              <svg className="size-8 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5m.75-9l3-1.5 3 1.5m-6 0l3 1.5m3-1.5l-3 1.5" />
              </svg>
            </div>
            <h2 className="text-xl font-semibold mb-2">Hex Dashboard Not Connected</h2>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              To display the global analytics dashboard, publish your Hex app and set the <code className="rounded bg-secondary px-1.5 py-0.5 text-sm font-mono">NEXT_PUBLIC_HEX_APP_URL</code> environment variable.
            </p>
            <div className="rounded-lg bg-secondary/50 p-4 text-left max-w-lg mx-auto space-y-3">
              <p className="text-sm font-medium">Setup steps:</p>
              <ol className="text-sm text-muted-foreground space-y-2 list-decimal list-inside">
                <li>Export data: <code className="rounded bg-secondary px-1 py-0.5 text-xs font-mono">GET /api/history/export</code></li>
                <li>Upload the JSON to your Hex project as a data source</li>
                <li>
                  Build charts: Win Rate vs AI Difficulty, Common Logical Fallacies, Avg Hume Nervousness during Rebuttals
                </li>
                <li>Publish the Hex app and copy the embed URL</li>
                <li>
                  Set <code className="rounded bg-secondary px-1 py-0.5 text-xs font-mono">NEXT_PUBLIC_HEX_APP_URL</code> in your <code className="rounded bg-secondary px-1 py-0.5 text-xs font-mono">.env.local</code>
                </li>
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
