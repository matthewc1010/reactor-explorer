import type { Page } from '@playwright/test'

/** GPU objects that are still alive, summed over every WebGL context that has not been lost. */
export interface LiveGl {
  readonly contexts: number
  readonly buffers: number
  readonly textures: number
  readonly programs: number
  readonly framebuffers: number
  readonly renderbuffers: number
  readonly vertexArrays: number
}

declare global {
  interface Window {
    __liveGl?: () => LiveGl
  }
}

/**
 * Counts WebGL objects as the page makes and frees them. Call it before the first `goto`.
 * It only counts: each call still goes to the browser's own method, with the same arguments.
 * A context that three.js lets go of with `forceContextLoss` frees everything in it, so lost
 * contexts are left out of the sums.
 */
export async function countGlObjects(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Kind = Exclude<keyof LiveGl, 'contexts'>
    const pairs: readonly (readonly [create: string, remove: string, kind: Kind])[] = [
      ['createBuffer', 'deleteBuffer', 'buffers'],
      ['createTexture', 'deleteTexture', 'textures'],
      ['createProgram', 'deleteProgram', 'programs'],
      ['createFramebuffer', 'deleteFramebuffer', 'framebuffers'],
      ['createRenderbuffer', 'deleteRenderbuffer', 'renderbuffers'],
      ['createVertexArray', 'deleteVertexArray', 'vertexArrays'],
    ]
    type Context = WebGLRenderingContext | WebGL2RenderingContext
    const live = new Map<Context, Record<Kind, number>>()
    const countsOf = (context: Context) => {
      let counts = live.get(context)
      if (!counts) {
        counts = {
          buffers: 0,
          textures: 0,
          programs: 0,
          framebuffers: 0,
          renderbuffers: 0,
          vertexArrays: 0,
        }
        live.set(context, counts)
      }
      return counts
    }
    type Method = (this: Context, ...args: unknown[]) => unknown
    for (const type of [WebGLRenderingContext, WebGL2RenderingContext]) {
      const methods = type.prototype as unknown as Record<string, Method | undefined>
      for (const [create, remove, kind] of pairs) {
        const made = methods[create]
        const freed = methods[remove]
        if (!made || !freed) continue
        methods[create] = function (this: Context, ...args: unknown[]) {
          const result = made.apply(this, args)
          if (result) countsOf(this)[kind] += 1
          return result
        }
        methods[remove] = function (this: Context, ...args: unknown[]) {
          // Deleting nothing, or deleting in a lost context, frees nothing.
          if (args[0] && !this.isContextLost()) countsOf(this)[kind] -= 1
          return freed.apply(this, args)
        }
      }
    }
    window.__liveGl = () => {
      const sum = {
        contexts: 0,
        buffers: 0,
        textures: 0,
        programs: 0,
        framebuffers: 0,
        renderbuffers: 0,
        vertexArrays: 0,
      }
      for (const [context, counts] of live) {
        if (context.isContextLost()) continue
        sum.contexts += 1
        for (const kind of Object.keys(counts) as Kind[]) sum[kind] += counts[kind]
      }
      return sum
    }
  })
}

/** What is alive now. Needs `countGlObjects` before the page loaded. */
export async function liveGl(page: Page): Promise<LiveGl> {
  return page.evaluate(() => window.__liveGl!())
}
