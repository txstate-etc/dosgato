import type { WebLink, ValidationFeedback, APIComponentTemplate, APIPageTemplate, APIDataTemplate } from '@dosgato/templating'
import { isBlank, omit } from 'txstate-utils'

export const PageTemplate1: APIPageTemplate = {
  type: 'page',
  templateKey: 'keyp1',
  name: 'pagetemplate1',
  areas: {
    links: ['keyc1', 'ownbar'],
    main: ['keyc2', 'keyc3', 'richtext', 'horizontalrule', 'textimage', 'columnlayout', 'documents', 'team', 'ownbar']
  },
  migrations: [],
  getLinks: (data: any) => [],
  getTags: (data: any) => data.title === 'Test Tags' ? ['tagtest'] : [],
  getFulltext: (data: any) => [data.title],
  validate: async (data: any) => {
    const errors: ValidationFeedback[] = []
    if (isBlank(data.title)) {
      errors.push({ path: 'title', message: 'Page title is required.' })
    } else if (data.title.length < 5) {
      errors.push({ path: 'title', message: 'Page title must be at least 5 characters.' })
    }
    return errors
  },
  templateTheme: 'Space'
}

export const PageTemplate2: APIPageTemplate = {
  type: 'page',
  templateKey: 'keyp2',
  name: 'pagetemplate2',
  areas: {
    main: ['keyc1', 'keyc2', 'keyc3', 'richtext', 'horizontalrule', 'documents'],
    // starts with the dyn_ prefix below, so tests can prove an exact static name wins
    dyn_static: ['keyc3']
  },
  dynamicAreas: {
    dyn_: ['keyc1', 'dynonly']
  },
  migrations: [],
  getLinks: (data: any) => {
    const links: WebLink[] = []
    links.push({ type: 'url', url: 'https://www.google.com' })
    links.push({ type: 'url', url: 'https://www.apple.com' })
    return links
  },
  getFulltext: (data: any) => [data.title],
  validate: async (data: any) => {
    const errors: ValidationFeedback[] = []
    if (isBlank(data.title)) {
      errors.push({ path: 'title', message: 'Page title is required.' })
    }
    return errors
  },
  templateTheme: 'Prairie'
}

export const PageTemplate3: APIPageTemplate = {
  type: 'page',
  templateKey: 'keyp3',
  name: 'pagetemplate3',
  areas: {
    main: ['keyc1', 'keyc2', 'keyc3', 'richtext', 'horizontalrule']
  },
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.title]
}

export const PageTemplate4: APIPageTemplate = {
  type: 'page',
  templateKey: 'keyp4',
  name: 'pagetemplate4',
  areas: {
    main: ['keyc3', 'richtext', 'horizontalrule']
  },
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.title]
}

// its section area is rendered by dosgato-render's test keyp5 with default HTML, max: 1 and the
// "generate" Customize Bar: the admin creates the gensection without opening its dialog
export const PageTemplate5: APIPageTemplate = {
  type: 'page',
  templateKey: 'keyp5',
  name: 'pagetemplate5',
  areas: {
    section: ['gensection']
  },
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.title]
}

export const LinkComponent: APIComponentTemplate = {
  type: 'component',
  templateKey: 'keyc1',
  name: 'Link',
  migrations: [],
  getLinks: (data: any) => [data.link],
  getFulltext: (data: any) => [data.text],
  validate: async (data: any) => {
    const errors: ValidationFeedback[] = []
    if (isBlank(data.link)) errors.push({ path: 'link', message: 'Link target is required.' })
    return errors
  }
}

export const PanelComponent: APIComponentTemplate = {
  type: 'component',
  templateKey: 'keyc2',
  name: 'Panel Component',
  displayCategory: 'Containers',
  areas: {
    content: [
      'keyc3',
      'richtext',
      'keyc1'
    ]
  },
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.text, data.title]
}

export const QuoteComponent: APIComponentTemplate = {
  type: 'component',
  templateKey: 'keyc3',
  name: 'Quote',
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.quote, data.author]
}

// only allowed through PageTemplate2's dyn_ dynamic area prefix, never in a static area
export const DynamicOnlyComponent: APIComponentTemplate = {
  type: 'component',
  templateKey: 'dynonly',
  name: 'Dynamic Only',
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.text]
}

// renders its own edit bar inside its markup (renderIncludesEditBar in dosgato-render's test
// components), for exercising Customize Bars in keyp1's links area
export const OwnBarComponent: APIComponentTemplate = {
  type: 'component',
  templateKey: 'ownbar',
  name: 'Own Bar',
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.text]
}

// accepts the minimal data the admin sends when generating it from a Customize Bar (templateKey
// plus the random id), so it is created without its dialog ever opening. It has an inner area
// because that is the reason to generate a component instead of rendering default HTML.
export const GenerateSectionComponent: APIComponentTemplate = {
  type: 'component',
  templateKey: 'gensection',
  name: 'Generated Section',
  areas: {
    content: ['richtext']
  },
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.title]
}

export const RichTextComponent: APIComponentTemplate = {
  type: 'component',
  templateKey: 'richtext',
  name: 'Rich Text',
  areas: {},
  migrations: [],
  getFulltext: (data: any) => [data.title],
  getHtml: (data: any) => [data.text],
  validate: async (data: any) => {
    const errors: ValidationFeedback[] = []
    if (isBlank(data.text)) errors.push({ message: 'Rich text is required.', path: 'text' })
    return errors
  }
}

export const TextImageComponent: APIComponentTemplate = {
  type: 'component',
  templateKey: 'textimage',
  name: 'Text & Image',
  areas: {},
  migrations: [],
  getLinks: (data: any) => [data.image, data.link],
  getFulltext: (data: any) => [data.title, data.text],
  validate: async (data: any) => {
    const errors: ValidationFeedback[] = []
    if (isBlank(data.title)) errors.push({ path: 'title', message: 'Title is required.' })
    return errors
  }
}

export const DocumentsComponent: APIComponentTemplate = {
  type: 'component',
  templateKey: 'documents',
  name: 'Documents',
  areas: {},
  migrations: [],
  getLinks: data => [data.assetfolder],
  validate: async (data, extras) => {
    if (isBlank(data.assetfolder)) return [{ path: 'assetfolder', message: 'You must choose an asset folder.' }]
    return []
  }
}

// two migrations with distinct effects so tests can tell exactly which ones ran for a
// requested schema version. The second depends on the first having run, so the tests
// also prove forward migrations run oldest first. The newest migration date across all
// fixture templates (2023-06-01) is also the API's current schema version.
export const HorizontalRule: APIComponentTemplate = {
  type: 'component',
  templateKey: 'horizontalrule',
  name: 'Horizontal Rule',
  migrations: [{
    createdAt: new Date('2023-01-01T00:00:00Z'),
    up: (data: any) => ({ ...data, weight: data.weight ?? 'thin' }),
    down: (data: any) => omit(data, 'weight')
  }, {
    createdAt: new Date('2023-06-01T00:00:00Z'),
    up: (data: any) => ({ ...data, color: data.color ?? (data.weight ? 'gray' : 'ran-before-weight') }),
    down: (data: any) => omit(data, 'color')
  }]
}

export const ColumnLayout: APIComponentTemplate = {
  type: 'component',
  templateKey: 'columnlayout',
  name: 'Column Layout',
  areas: {
    row: ['keyc2', 'keyc1']
  },
  displayCategory: 'Containers'
}

// Two component templates that legitimately nest into each other, forming an intentional
// 2-cycle in the availableComponents graph (mirrors the real gato-prebuilt-orgchart-team /
// gato-prebuilt-orgchart-teammember cycle). The API must tolerate this without infinite
// recursion. The cycle is made reachable from a page template by adding `team` to
// PageTemplate1.areas.main above.
export const TeamComponent: APIComponentTemplate = {
  type: 'component',
  templateKey: 'team',
  name: 'Team',
  displayCategory: 'Containers',
  areas: {
    members: ['teammember']
  },
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.title]
}

export const TeamMemberComponent: APIComponentTemplate = {
  type: 'component',
  templateKey: 'teammember',
  name: 'Team Member',
  areas: {
    teams: ['team']
  },
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.name]
}

export const ColorData: APIDataTemplate = {
  type: 'data',
  templateKey: 'keyd1',
  name: 'Colors',
  // only touches entries that opt in, so fixture data used by other tests is unaffected.
  // dated exactly at the current schema version to prove that boundary is inclusive.
  migrations: [{
    createdAt: new Date('2023-06-01T00:00:00Z'),
    up: (data: any) => data.migrateMe ? { ...data, migrated: true } : data,
    down: (data: any) => omit(data, 'migrated')
  }],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.title],
  validate: async (data: any) => {
    const errors: ValidationFeedback[] = []
    if (isBlank(data.title)) {
      errors.push({ path: 'title', message: 'Title is required' })
    }
    return errors
  },
  computeName: data => data.title
}

export const BuildingData: APIDataTemplate = {
  type: 'data',
  templateKey: 'keyd2',
  global: true,
  name: 'Buildings',
  migrations: [],
  getLinks: (data: any) => {
    const links: WebLink[] = []
    links.push({ type: 'url', url: 'https://www.google.com' })
    links.push({ type: 'url', url: 'https://www.apple.com' })
    return links
  },
  getFulltext: (data: any) => [data.name],
  validate: async (data: any) => {
    const errors: ValidationFeedback[] = []
    if (isBlank(data.name)) {
      errors.push({ path: 'name', message: 'Building name is required.' })
    }
    if (data.floors && data.floors > 5) {
      errors.push({ path: 'floors', message: 'Building is too tall. Too many stairs to climb' })
    }
    return errors
  },
  computeName: data => data.name
}

export const ArticleData: APIDataTemplate = {
  type: 'data',
  templateKey: 'articledatakey',
  name: 'Articles',
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.title, data.author],
  computeName: data => data.title
}

export const SongData: APIDataTemplate = {
  type: 'data',
  templateKey: 'songdatakey',
  name: 'Songs',
  migrations: [],
  getLinks: (data: any) => [],
  getFulltext: (data: any) => [data.title, data.artist],
  computeName: data => data.title,
  nopublish: true
}
