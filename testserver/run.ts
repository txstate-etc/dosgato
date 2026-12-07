import { AnalyticsClient, jwtAuthenticate, type StoredInteractionEvent } from 'fastify-txstate'
import { AssetServiceInternal, DGServer, requestResizes, userContext } from '../src/index.js'
import db from 'mysql2-async/db'
import { fixtures } from './fixtures.js'
import { PageTemplate1, PageTemplate2, PageTemplate3, PageTemplate4, LinkComponent, PanelComponent, QuoteComponent, ColorData, BuildingData, ArticleData, RichTextComponent, HorizontalRule, TextImageComponent, ColumnLayout, DocumentsComponent, SongData, TeamComponent, TeamMemberComponent, DynamicOnlyComponent, OwnBarComponent, PageTemplate5, GenerateSectionComponent } from './fixturetemplates.js'

const userEvents: StoredInteractionEvent[] = []

/** Fake semantic search for automated tests. Maps a query to fixture binaries with fixed scores
 * and records every call so tests can check the hints it received. */
const vectorSearchCalls: { search: string, opts: { limit: number, mimes?: string[] } }[] = []
const blankpdfChecksum = Buffer.from('3ca054a20869a20013aa62b5e2bcb5c2a2ac3fe7be4bc195a872ae0b11fb9359', 'hex').toString('base64url')
const bobcatChecksum = Buffer.from('43b1cdd66a05b515b113f80bcafc4cf01dac2b90ab8c1df8f362edb6381b58c1', 'hex').toString('base64url')
const vectorResults: Record<string, { checksum: string, score: number }[]> = {
  feline: [{ checksum: bobcatChecksum, score: 0.9 }],
  blank: [{ checksum: bobcatChecksum, score: 0.5 }],
  ranked: [{ checksum: blankpdfChecksum, score: 0.4 }, { checksum: bobcatChecksum, score: 0.8 }]
}
async function assetVectorSearch (search: string, opts: { limit: number, mimes?: string[] }) {
  vectorSearchCalls.push({ search, opts })
  if (search === 'explode') throw new Error('vector search failed')
  return vectorResults[search] ?? []
}

/** Collects analytics events in memory so automated tests can read them back
 * via GET /userEvents instead of shipping them to elasticsearch. */
class MemoryAnalyticsClient extends AnalyticsClient {
  async push (events: StoredInteractionEvent[]) {
    userEvents.push(...events)
  }
}

async function main () {
  const server = new DGServer({ authenticate: jwtAuthenticate({ authenticateAll: true }) })

  server.app.get('/userEvents', async (req, res) => userEvents)

  server.app.delete('/userEvents', async (req, res) => {
    userEvents.length = 0
    return { success: true }
  })

  server.app.get('/vectorSearchCalls', async (req, res) => vectorSearchCalls)

  /** Exposes the mutationlog table so automated tests can verify that the `after`
   * hook is recording successful mutations against the correct user. */
  server.app.get('/mutationlog', async (req, res) => {
    return await db.getall<{ createdAt: Date, login: string, mutation: string | null, query: string, variables: any }>(`
      SELECT m.createdAt, u.login, m.mutation, m.query, m.variables
      FROM mutationlog m
      INNER JOIN users u ON u.id = m.userId
      ORDER BY m.createdAt DESC
    `)
  })

  await server.start({
    fixtures,
    analytics: { analyticsClient: new MemoryAnalyticsClient() },
    assetVectorSearch,
    userSearch: async (search: string) => {
      return [{ login: 'ab12', firstname: 'April', lastname: 'Bar', email: 'ab12@example.com', enabled: true }]
    },
    templates: [
      PageTemplate1,
      PageTemplate2,
      PageTemplate3,
      PageTemplate4,
      LinkComponent,
      PanelComponent,
      QuoteComponent,
      HorizontalRule,
      ColorData,
      BuildingData,
      ArticleData,
      SongData,
      RichTextComponent,
      TextImageComponent,
      ColumnLayout,
      DocumentsComponent,
      TeamComponent,
      TeamMemberComponent,
      DynamicOnlyComponent,
      OwnBarComponent,
      PageTemplate5,
      GenerateSectionComponent
    ],
    assetMeta: {
      getFulltext: data => [data.meta?.title, data.meta?.description]
    }
  })
}

main().then(async () => {
  const ctx = await userContext('su01')
  const [asset] = await ctx.svc(AssetServiceInternal).find({ names: ['bobcat'] })
  await requestResizes(asset)
}).catch((e: unknown) => {
  console.error(e)
  process.exit(1)
})
