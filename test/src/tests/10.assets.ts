import { expect } from 'chai'
import { keyby } from 'txstate-utils'
import { getJson, query } from '../common.js'

describe('assetfolders', () => {
  let testSiteId: string
  let folderhash: any
  before(async () => {
    const { sites } = await query('{ sites { id name rootAssetFolder { id name folders(recursive: true, filter: { deleteStates: [ALL] } ) { id name } } } }')
    const site8 = sites.find((s: any) => s.name === 'site8')
    testSiteId = site8.id
    folderhash = keyby(site8.rootAssetFolder.folders, 'name')
    folderhash[site8.rootAssetFolder.name] = { id: site8.rootAssetFolder.id, name: site8.rootAssetFolder.name }
  })
  it('should retrieve asset folders recursively', async () => {
    const { sites } = await query(`{ sites(filter: { ids: [${testSiteId}] }) { id rootAssetFolder { id folders(recursive: true, filter: { deleteStates: [ALL] }) { name } } } }`)
    expect(sites[0].rootAssetFolder.folders).to.deep.include.members([{ name: 'folder-a' }, { name: 'folder-d' }, { name: 'folder-f' }, { name: 'folder-h' }, { name: 'folder-j' }, { name: 'folder-l' }])
  })
  it('should retrieve asset folders by id', async () => {
    const { sites } = await query(`{ sites(filter: { ids: [${testSiteId}] }) { id rootAssetFolder { id folders(filter: { ids: ["${folderhash['folder-a'].id}","${folderhash['folder-b'].id}"]}) { id name } } } }`)
    expect(sites[0].rootAssetFolder.folders).to.have.lengthOf(2)
    expect(sites[0].rootAssetFolder.folders).to.have.deep.members([folderhash['folder-a'], folderhash['folder-b']])
  })
  it('should retrieve deleted asset folders', async () => {
    const { sites } = await query(`{ sites(filter: { ids: [${testSiteId}] }) { id rootAssetFolder { id folders(filter: { deleteStates: [DELETED, ORPHAN_NOTDELETED, ORPHAN_MARKEDFORDELETE, ORPHAN_DELETED] }) { name } } } }`)
    expect(sites[0].rootAssetFolder.folders).to.deep.equal([{ name: 'folder-d' }])
  })
  it('should retrieve asset folders by child id', async () => {
    const { sites } = await query(`{ sites(filter: { ids: [${testSiteId}] }) { id rootAssetFolder { id name folders(recursive: true, filter: { childOfFolderIds: ["${folderhash['folder-a'].id}","${folderhash['folder-e'].id}"] }) { id name } } } }`)
    expect(sites[0].rootAssetFolder.folders).to.have.lengthOf(4)
    expect(sites[0].rootAssetFolder.folders).to.have.deep.members([folderhash['folder-f'], folderhash['folder-g'], folderhash['folder-i'], folderhash['folder-j']])
  })
  it('should retrieve asset folders by site id', async () => {
    const { sites } = await query(`{ sites(filter: { ids: [${testSiteId}] }) { id rootAssetFolder { id name folders(filter: { siteIds: [${testSiteId}], deleteStates: [ALL] }) { id name } } } }`)
    expect(sites[0].rootAssetFolder.folders).to.deep.include.members([folderhash['folder-a'], folderhash['folder-b'], folderhash['folder-c'], folderhash['folder-d'], folderhash['folder-e']])
  })
})

interface Asset {
  id: string
  mime: string
  name: string
  extension: string
  path: string
  filename: string
  checksum: string
  box?: {
    width: number
    height: number
  }
  resizes: {
    width: number
    height: number
    mime: string
  }
  folder: {
    id: string
  }
  site: {
    id: string
    name: string
  }
}
describe('assets', () => {
  let allAssets: Asset[]
  before(async () => {
    const aList = await query<{ assets: Asset[] }>('{ assets { id mime name filename path checksum box { width height } resizes { width height mime } folder { id } site { id, name } } }')
    // Rename bobcat.jpg asset to bobCAT.jpg
    const asset = aList.assets.filter(a => a.site.name === 'site1').find(a => a.filename === 'bobcat.jpg')!
    const resp = await query('mutation renameAsset ($id: ID!, $name: FilenameSafeString!) { renameAsset (assetId: $id, name: $name) { asset { id name } } }', {
      id: asset.id,
      name: 'BobCAT'
    })
    const { assets } = await query<{ assets: Asset[] }>('{ assets { id mime name filename path checksum box { width height } resizes { width height mime } folder { id } site { id, name } } }')
    allAssets = assets
  })
  it('should have width and height for images', async () => {
    for (const a of allAssets) {
      if (a.mime.startsWith('image/')) expect(a.box?.width).to.be.greaterThan(0)
    }
  })
  it('should retrieve an asset by ID', async () => {
    const assetId = allAssets[0].id
    const { assets } = await query<{ assets: [Asset] }>('query getAssetById ($assetId: ID!) { assets (filter: { ids: [$assetId] }) { id name } }', { assetId })
    expect(assets).to.have.lengthOf(1)
    expect(assets[0].id).to.equal(assetId)
  })
  it('should retrieve assets by site ID', async () => {
    const siteId = allAssets[0].site.id
    const { assets } = await query<{ assets: Asset[] }>('query getAssetById ($siteId: ID!) { assets (filter: { siteIds: [$siteId] }) { id name site { id } } }', { siteId })
    expect(assets.length).to.be.greaterThan(0)
    for (const a of assets) expect(a.site.id).to.equal(siteId)
  })
  it('should retrieve assets by checksum', async () => {
    const checksum = allAssets[0].checksum
    const { assets } = await query<{ assets: [Asset] }>('query getAssetById ($checksum: String!) { assets (filter: { checksums: [$checksum] }) { id name checksum } }', { checksum })
    expect(assets.length).to.be.greaterThan(0)
    for (const a of assets) expect(a.checksum).to.equal(checksum)
  })
  it('should retrieve assets by folder ID', async () => {
    const folderId = allAssets[0].folder.id
    const { assets } = await query<{ assets: Asset[] }>('query getAssetById ($folderId: ID!) { assets (filter: { folderIds: [$folderId] }) { id name folder { id } } }', { folderId })
    expect(assets.length).to.be.greaterThan(0)
    for (const a of assets) expect(a.folder.id).to.equal(folderId)
  })
  it('should retrieve assets by name', async () => {
    const { assets } = await query<{ assets: Asset[] }>('query getAssetByName ($name: FilenameSafeString!) { assets (filter: { names: [$name] }) { id name } }', { name: 'bobcat' })
    expect(assets.length).to.be.greaterThan(0)
    for (const a of assets) expect(a.name.toLocaleLowerCase()).to.equal('bobcat')
  })
  it('should retrieve assets by path', async () => {
    const { assets } = await query<{ assets: Asset[] }>('query getAssetByPath ($path: FilenameSafePath!) { assets(filter: { paths: [$path] }) { id name extension }}', { path: '/site1/bobcat' })
    expect(assets[0].name).to.equal('BobCAT')
  })
  it('should retrieve assets by path (case insensitive)', async () => {
    const { assets } = await query<{ assets: Asset[] }>('query getAssetByPath ($path: FilenameSafePath!) { assets(filter: { paths: [$path] }) { id name extension }}', { path: '/site1/BOBCAT' })
    expect(assets[0].name).to.equal('BobCAT')
  })
  it('should retrieve assets by ancestor path', async () => {
    const resp = await query<{ assets: Asset[] }>('{ assets (filter: { beneath: ["/site1"] }) { id name path } }')
    expect(resp.assets.length).to.be.greaterThan(0)
    for (const a of resp.assets) expect(a.path.startsWith('/site1/')).to.be.true
  })
  it('should get no assets when filtered by non-existing ancestor path', async () => {
    const resp = await query<{ assets: Asset[] }>('{ assets(filter: { beneath: ["/nonsense"] }) { id name path } }')
    expect(resp.assets.length).to.equal(0)
    const resp2 = await query<{ assets: Asset[] }>('{ assets(filter: { beneath: ["/site1/nonsense"] }) { id name path } }')
    expect(resp2.assets.length).to.equal(0)
  })
  it('should retrieve asset by link', async () => {
    const asset = allAssets.filter(a => a.site.name === 'site1').find(a => a.filename === 'blankpdf.pdf')!
    const { assets } = await query<{ assets: Asset[] }>('query getAssetByLink ($links: [AssetLinkInput!]!) { assets(filter: { links: $links }) { id name extension filename size checksum site { id name }}}', { links: [{ linkId: asset.id, path: '/site1/blankpdf', siteId: asset.site.id, checksum: '' }] })
    expect(assets[0].checksum).to.equal('PKBUoghpogATqmK14ry1wqKsP-e-S8GVqHKuCxH7k1k')
  })
  it('should retrieve asset by link (with broken id - should default to path)', async () => {
    const asset = allAssets.filter(a => a.site.name === 'site1').find(a => a.filename === 'blankpdf.pdf')!
    const { assets } = await query<{ assets: Asset[] }>('query getAssetByLink ($links: [AssetLinkInput!]!) { assets(filter: { links: $links }) { id name extension filename size checksum site { id name }}}', { links: [{ linkId: asset.id + 'a', path: '/site1/blankpdf', siteId: asset.site.id, checksum: '' }] })
    expect(assets[0].checksum).to.equal('PKBUoghpogATqmK14ry1wqKsP-e-S8GVqHKuCxH7k1k')
  })
  it('should retrieve assets by ancestor path (beneath filter)', async () => {
    // only asset beneath /site1/images is anotherbobcat.jpg, which is deleted, so it
    // should only appear when the deleteStates filter is widened
    const resp = await query<{ assets: Asset[] }>('{ assets(filter: { beneath: ["/site1/images"] }) { id name path filename } }')
    expect(resp.assets.length).to.equal(0)
    const resp2 = await query<{ assets: Asset[] }>('{ assets(filter: { beneath: ["/site1/images"], deleteStates: [ALL] }) { id name path filename } }')
    expect(resp2.assets.length).to.be.greaterThan(0)
    for (const a of resp2.assets) expect(a.path.startsWith('/site1/images/')).to.be.true
    expect(resp2.assets.map(a => a.filename)).to.contain('anotherbobcat.jpg')
  })
  it('should retrieve assets by parent path', async () => {
    const site1Filenames = allAssets.filter(a => a.site.name === 'site1').map(a => a.filename)
    const { assets } = await query<{ assets: Asset[] }>('query getDGAPIAssetsByPath ($path: UrlSafePath!) { assets(filter: { parentPaths: [$path] }) { id name extension filename }}', { path: '/site1' })
    // { "id": "In_iLDmeSv", "name": "blankpdf", "extension": "pdf" }, { "id": "jg3-gl2HdR", "name": "bobcat", "extension": "jpg" }
    expect(assets.length).to.equal(site1Filenames.length)
    for (const filename of assets.map(a => a.filename)) {
      expect(site1Filenames).to.contain(filename)
    }
  })
  it('should retrieve assets by bytes (greater than)', async () => {
    const { assets } = await query<{ assets: Asset[] }>('query getDGAPIAssetsBySize ($size: LargeInt!) { assets(filter: { bytes: $size }) { id name extension filename size checksum site { id name }}}', { size: 1265 })
    // { "id": "FNliuvzd-U", "filename": "bobcat.jpg", "size": 3793056, "site": { "id": "7", "name": "site1"}}
    expect(assets.length).to.be.greaterThan(0)
    const site1Filenames = assets.filter(a => a.site.name === 'site1').map(a => a.filename)
    expect(site1Filenames).to.contain('BobCAT.jpg')
  })
  it('should retrieve assets by bytes (less than)', async () => {
    const { assets } = await query<{ assets: Asset[] }>('query getDGAPIAssetsBySize ($size: LargeInt!) { assets(filter: { bytes: $size }) { id name extension filename size checksum site { id name }}}', { size: -1265 })
    // { "id": "3fg2JqZ2Kv", "filename": "blankpdf.pdf", "size": 1264, "site": { "id": "7", "name": "site1"}},
    // { "id": "zgc7eUI06H", "filename": "blankpdf.pdf", "size": 1264, "site": { "id": "2", "name": "site8"}}
    expect(assets.length).to.be.greaterThan(1)
    const site1Filenames = assets.filter(a => a.site.name === 'site1').map(a => a.filename)
    expect(site1Filenames).to.contain('blankpdf.pdf')
  })
  it('should filter assets by modifiedBefore and modifiedAfter', async () => {
    const { assets } = await query('{ assets { id modifiedAt } }')
    const times = assets.map((x: any) => new Date(x.modifiedAt).getTime()).sort((a: number, b: number) => a - b)
    const threshold = new Date(times[Math.floor(times.length / 2)]).toISOString()
    const expectedBefore = assets.filter((x: any) => new Date(x.modifiedAt).toISOString() < threshold).map((x: any) => x.id)
    const expectedAfter = assets.filter((x: any) => new Date(x.modifiedAt).toISOString() > threshold).map((x: any) => x.id)
    const { assets: before } = await query('query getAssetsModifiedBefore ($date: DateTime!) { assets(filter: { modifiedBefore: $date }) { id } }', { date: threshold })
    expect(before.map((x: any) => x.id)).to.have.members(expectedBefore)
    const { assets: after } = await query('query getAssetsModifiedAfter ($date: DateTime!) { assets(filter: { modifiedAfter: $date }) { id } }', { date: threshold })
    expect(after.map((x: any) => x.id)).to.have.members(expectedAfter)
    const { assets: future } = await query('query getAssetsModifiedAfter ($date: DateTime!) { assets(filter: { modifiedAfter: $date }) { id } }', { date: new Date(times[times.length - 1] + 1000).toISOString() })
    expect(future).to.have.lengthOf(0)
  })
  it('should search for assets filtered by modifiedBefore', async () => {
    const { assets } = await query('query searchAssetsModifiedBefore ($date: DateTime!) { assets(filter: { search: "bobcat", modifiedBefore: $date }) { id } }', { date: new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString() })
    expect(assets.length).to.be.greaterThan(0)
  })
  it('should retrieve assets by mime type', async () => {
    const { assets } = await query<{ assets: Asset[] }>('query getDGAPIAssetsByMime ($mimes: [String!]!) { assets(filter: { mimes: $mimes }) { id mime filename } }', { mimes: ['application/pdf'] })
    expect(assets.length).to.be.greaterThan(0)
    for (const a of assets) expect(a.mime).to.equal('application/pdf')
  })
  it('should retrieve assets by wildcard mime type', async () => {
    const { assets } = await query<{ assets: Asset[] }>('query getDGAPIAssetsByMime ($mimes: [String!]!) { assets(filter: { mimes: $mimes }) { id mime filename } }', { mimes: ['image/*'] })
    expect(assets.length).to.be.greaterThan(0)
    for (const a of assets) expect(a.mime).to.match(/^image\//)
  })
  it('should retrieve assets by extension', async () => {
    const { assets } = await query<{ assets: Asset[] }>('query getDGAPIAssetsByExtension ($extensions: [String!]!) { assets(filter: { extensions: $extensions }) { id extension filename } }', { extensions: ['jpeg'] })
    expect(assets.length).to.be.greaterThan(0)
    for (const a of assets) expect(a.extension).to.equal('jpg')
  })
  it('should retrieve assets matching either mime type or extension', async () => {
    const { assets } = await query<{ assets: Asset[] }>('query getDGAPIAssetsByMimeOrExtension ($mimes: [String!]!, $extensions: [String!]!) { assets(filter: { mimes: $mimes, extensions: $extensions }) { id mime filename } }', { mimes: ['application/pdf'], extensions: ['jpg'] })
    const mimes = new Set(assets.map(a => a.mime))
    expect(mimes).to.have.all.keys('application/pdf', 'image/jpeg')
  })
  it('should retrieve no assets for an unknown extension', async () => {
    const { assets } = await query<{ assets: Asset[] }>('query getDGAPIAssetsByExtension ($extensions: [String!]!) { assets(filter: { extensions: $extensions }) { id } }', { extensions: ['notarealextension'] })
    expect(assets.length).to.equal(0)
  })
  it('should search for assets filtered by mime type', async () => {
    const { assets } = await query<{ assets: Asset[] }>('query getDGAPIAssetsSearchByMime ($search: String!, $mimes: [String!]!) { assets(filter: { search: $search, mimes: $mimes }) { id mime filename } }', { search: 'bobcat', mimes: ['image/jpeg'] })
    expect(assets.length).to.be.greaterThan(0)
    for (const a of assets) expect(a.mime).to.equal('image/jpeg')
  })
  it('should retrieve only deleted assets', async () => {
    const { assets } = await query<{ assets: (Asset & { deleteState: string })[] }>('query getDGAPIDeletedAssets ($deleteStates: [DeleteStateInput!]!) { assets(filter: { deleteStates: $deleteStates }) { id name extension filename size checksum deleteState site { id name }}}', { deleteStates: ['DELETED'] })
    for (const a of assets) expect(a.deleteState).to.equal('DELETED')
    const filenames = assets.map(a => a.filename)
    expect(filenames).to.contain('anotherbobcat.jpg')
    expect(filenames).to.not.contain('BobCAT.jpg')
  })
  it('should retrieve assets that are not fully deleted by default', async () => {
    const { assets } = await query<{ assets: (Asset & { deleteState: string })[] }>('{ assets { id name filename deleteState site { id name } } }')
    expect(assets.length).to.be.greaterThan(0)
    for (const a of assets) expect(a.deleteState).to.not.equal('DELETED')
    const filenames = assets.map(a => a.filename)
    expect(filenames).to.contain('BobCAT.jpg')
    // anotherbobcat.jpg is fully deleted in the fixtures
    expect(filenames).to.not.contain('anotherbobcat.jpg')
  })
  it('should retrieve pages that contain links to the asset', async () => {
    const { assets } = await query('{ assets (filter: { paths: ["/site1/bobcat"] }) { id name } }')
    const bobcatAsset = assets[0]
    const resp = await query('query getPagesReferencingAsset ($assetId: ID!) { pages (filter: { assetReferenced: $assetId }) { id name } }', { assetId: bobcatAsset.id })
    const resultPageNames = resp.pages.map((p: any) => p.name)
    expect(resultPageNames).to.have.members(['pagewithasset'])
  })
  it('should search for assets', async () => {
    const { assets } = await query('{ assets (filter: { search: "blank" }) { id name } }')
    expect(assets.map(a => a.name)).to.include('blankpdf')
  })
  it('should report that semantic asset search is available', async () => {
    const { access } = await query('{ access { semanticAssetSearch } }')
    expect(access.semanticAssetSearch).to.equal(true)
  })
  it('should not run semantic search by default', async () => {
    const { assets } = await query('{ assets (filter: { search: "feline" }) { id name } }')
    expect(assets).to.have.lengthOf(0)
  })
  it('should find assets with semantic search', async () => {
    const { assets } = await query('{ assets (filter: { search: "feline", searchMode: SEMANTIC }) { id name } }')
    const names = assets.map(a => a.name.toLowerCase())
    expect(names).to.include('bobcat')
    expect(names).to.not.include('blankpdf')
  })
  it('should rank semantic results by score', async () => {
    const { assets } = await query('{ assets (filter: { search: "ranked", searchMode: SEMANTIC }) { id name } }')
    const names = assets.map(a => a.name.toLowerCase())
    expect(names).to.include('blankpdf')
    expect(names[0]).to.equal('bobcat')
  })
  it('should apply other filters to semantic results', async () => {
    const { assets } = await query('{ assets (filter: { search: "ranked", searchMode: SEMANTIC, mimes: ["application/pdf"] }) { id name } }')
    expect(assets.length).to.be.greaterThan(0)
    for (const a of assets) expect(a.name).to.equal('blankpdf')
  })
  it('should pass a mime hint to the vector search', async () => {
    await query('{ assets (filter: { search: "feline", searchMode: SEMANTIC, mimes: ["image/*"], extensions: ["pdf"] }) { id } }')
    const calls = await getJson<{ search: string, opts: { limit: number, mimes?: string[] } }[]>('/vectorSearchCalls')
    const last = calls[calls.length - 1]
    expect(last.search).to.equal('feline')
    expect(last.opts.limit).to.equal(1000)
    expect(last.opts.mimes).to.include.members(['image/*', 'application/pdf'])
  })
  it('should combine text and semantic results, text phrase matches first', async () => {
    const { assets } = await query('{ assets (filter: { search: "blank", searchMode: COMBINED }) { id name } }')
    const names = assets.map(a => a.name.toLowerCase())
    expect(names).to.include('bobcat')
    expect(names[0]).to.equal('blankpdf')
  })
  it('should return semantic results in combined mode when text finds nothing', async () => {
    const { assets } = await query('{ assets (filter: { search: "feline", searchMode: COMBINED }) { id name } }')
    const names = assets.map(a => a.name.toLowerCase())
    expect(names).to.include('bobcat')
    expect(names).to.not.include('blankpdf')
  })
  it('should skip semantic search in combined mode when the search is an exact asset ID', async () => {
    const { assets: [bobcat] } = await query('{ assets (filter: { names: ["bobcat"] }) { id } }')
    const before = (await getJson<any[]>('/vectorSearchCalls')).length
    const { assets } = await query(`{ assets (filter: { search: "${bobcat.id}", searchMode: COMBINED }) { id } }`)
    expect(assets.map(a => a.id)).to.include(bobcat.id)
    expect((await getJson<any[]>('/vectorSearchCalls')).length).to.equal(before)
  })
  it('should fail the query when the vector search throws', async () => {
    await expect(query('{ assets (filter: { search: "explode", searchMode: COMBINED }) { id } }')).to.be.rejected
  })
})
