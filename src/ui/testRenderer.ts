/**
 * A small React renderer for tests, so that tests can run React's real client path (state, effects,
 * error boundaries, Suspense and transitions) in Node, with no browser and no DOM. It builds a plain
 * tree and prints only what would be on screen: Suspense hides old content with `hideInstance`, and
 * hidden parts are left out.
 *
 * It uses the copy of `react-reconciler` that React Three Fiber ships, which always matches React.
 */
import type { ReactNode } from 'react'
import { createContext } from 'react'
import createReconciler from '@react-three/fiber/react-reconciler'
import { ConcurrentRoot, DefaultEventPriority } from '@react-three/fiber/react-reconciler/constants'

export interface HostElement {
  readonly kind: 'element'
  readonly type: string
  props: Readonly<Record<string, unknown>>
  readonly children: HostNode[]
  hidden: boolean
  /**
   * A little of the DOM, for components that write to their elements from the shared loop: text,
   * `data-` attributes and style properties. A canvas has no drawing context here.
   */
  textContent: string | null
  readonly dataset: Record<string, string>
  /** Attributes set with `toggleAttribute`. */
  readonly toggled: Set<string>
  readonly style: { setProperty(name: string, value: string): void }
  toggleAttribute(name: string, force?: boolean): boolean
  getContext(): null
}

interface HostText {
  readonly kind: 'text'
  text: string
  hidden: boolean
}

type HostNode = HostElement | HostText

interface HostRoot {
  readonly children: HostNode[]
}

const NO_CONTEXT = {}
const priority = { current: 0 }

function attributes({ props, dataset, toggled }: HostElement): string {
  const data = Object.entries(dataset).map(([name, value]) => [`data-${name}`, value] as const)
  const flags = [...toggled].map((name) => [name, ''] as const)
  return [...Object.entries(props), ...data, ...flags]
    .filter(([name, value]) => name !== 'children' && ['string', 'number'].includes(typeof value))
    .map(([name, value]) => ` ${name === 'className' ? 'class' : name}="${String(value)}"`)
    .join('')
}

function print(nodes: readonly HostNode[]): string {
  return nodes
    .filter((node) => !node.hidden)
    .map((node) => {
      if (node.kind === 'text') return node.text
      // As in the DOM, written text takes the place of the children.
      const inside = node.textContent ?? print(node.children)
      return `<${node.type}${attributes(node)}>${inside}</${node.type}>`
    })
    .join('')
}

function findIn(
  nodes: readonly HostNode[],
  matches: (node: HostElement) => boolean,
): HostElement | undefined {
  for (const node of nodes) {
    if (node.hidden || node.kind === 'text') continue
    if (matches(node)) return node
    const inside = findIn(node.children, matches)
    if (inside) return inside
  }
  return undefined
}

function textOf(props: Readonly<Record<string, unknown>>): HostText[] {
  const { children } = props
  return typeof children === 'string' || typeof children === 'number'
    ? [{ kind: 'text', text: String(children), hidden: false }]
    : []
}

function remove(list: HostNode[], node: HostNode) {
  const index = list.indexOf(node)
  if (index >= 0) list.splice(index, 1)
}

function insert(list: HostNode[], node: HostNode, before: HostNode) {
  remove(list, node)
  list.splice(list.indexOf(before), 0, node)
}

function append(list: HostNode[], node: HostNode) {
  remove(list, node)
  list.push(node)
}

const hostConfig = {
  isPrimaryRenderer: false,
  warnsIfNotActing: false,
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  supportsMicrotasks: true,
  scheduleMicrotask: queueMicrotask,
  scheduleTimeout: setTimeout,
  cancelTimeout: clearTimeout,
  noTimeout: -1,
  NotPendingTransition: null,
  HostTransitionContext: createContext(null),

  createInstance: (type: string, props: Record<string, unknown>): HostElement => {
    const toggled = new Set<string>()
    return {
      kind: 'element',
      type,
      props,
      children: textOf(props),
      hidden: false,
      textContent: null,
      dataset: {},
      toggled,
      style: { setProperty: () => {} },
      toggleAttribute: (name, force = !toggled.has(name)) => {
        if (force) toggled.add(name)
        else toggled.delete(name)
        return force
      },
      getContext: () => null,
    }
  },
  createTextInstance: (text: string): HostText => ({ kind: 'text', text, hidden: false }),
  appendInitialChild: (parent: HostElement, child: HostNode) => append(parent.children, child),
  appendChild: (parent: HostElement, child: HostNode) => append(parent.children, child),
  insertBefore: (parent: HostElement, child: HostNode, before: HostNode) =>
    insert(parent.children, child, before),
  removeChild: (parent: HostElement, child: HostNode) => remove(parent.children, child),
  appendChildToContainer: (root: HostRoot, child: HostNode) => append(root.children, child),
  insertInContainerBefore: (root: HostRoot, child: HostNode, before: HostNode) =>
    insert(root.children, child, before),
  removeChildFromContainer: (root: HostRoot, child: HostNode) => remove(root.children, child),
  clearContainer: (root: HostRoot) => {
    root.children.length = 0
  },
  commitUpdate: (
    instance: HostElement,
    _type: string,
    _old: unknown,
    props: Record<string, unknown>,
  ) => {
    instance.props = props
    const text = textOf(props)
    if (text.length > 0) instance.children.splice(0, instance.children.length, ...text)
  },
  commitTextUpdate: (instance: HostText, _old: string, text: string) => {
    instance.text = text
  },
  shouldSetTextContent: (_type: string, props: Record<string, unknown>) => textOf(props).length > 0,
  resetTextContent: (instance: HostElement) => {
    instance.children.length = 0
  },
  hideInstance: (node: HostNode) => {
    node.hidden = true
  },
  unhideInstance: (node: HostNode) => {
    node.hidden = false
  },
  hideTextInstance: (node: HostNode) => {
    node.hidden = true
  },
  unhideTextInstance: (node: HostNode) => {
    node.hidden = false
  },

  getRootHostContext: () => NO_CONTEXT,
  getChildHostContext: () => NO_CONTEXT,
  getPublicInstance: (instance: HostNode) => instance,
  finalizeInitialChildren: () => false,
  commitMount: () => {},
  prepareForCommit: () => null,
  resetAfterCommit: () => {},
  preparePortalMount: () => {},
  getInstanceFromNode: () => null,
  beforeActiveInstanceBlur: () => {},
  afterActiveInstanceBlur: () => {},
  detachDeletedInstance: () => {},
  prepareScopeUpdate: () => {},
  getInstanceFromScope: () => null,
  shouldAttemptEagerTransition: () => false,
  trackSchedulerEvent: () => {},
  resolveEventType: () => null,
  resolveEventTimeStamp: () => -1.1,
  requestPostPaintCallback: () => {},
  maySuspendCommit: () => false,
  preloadInstance: () => true,
  maySuspendCommitOnUpdate: () => false,
  maySuspendCommitInSyncRender: () => false,
  startSuspendingCommit: () => null,
  getSuspendedCommitReason: () => null,
  suspendInstance: () => {},
  waitForCommitToBeReady: () => null,
  resetFormInstance: () => {},
  setCurrentUpdatePriority: (next: number) => {
    priority.current = next
  },
  getCurrentUpdatePriority: () => priority.current,
  resolveUpdatePriority: () => priority.current || DefaultEventPriority,
  // View transitions, gestures and fragment refs: this renderer has nothing to animate or measure.
  applyViewTransitionName: () => {},
  restoreViewTransitionName: () => {},
  cancelViewTransitionName: () => {},
  cancelRootViewTransitionName: () => {},
  restoreRootViewTransitionName: () => {},
  InstanceMeasurement: null,
  measureInstance: () => null,
  measureClonedInstance: () => null,
  wasInstanceInViewport: () => true,
  hasInstanceChanged: () => false,
  hasInstanceAffectedParent: () => false,
  suspendOnActiveViewTransition: () => {},
  startViewTransition: (...args: unknown[]) => {
    // The mutation, layout and spawned work callbacks (arguments 3, 4 and 6), as React DOM does with
    // no view transitions. Its arguments are (suspended state, root container, transition types,
    // mutation, layout, after mutation, spawned work, passive, error, ...).
    for (const index of [3, 4, 6]) (args[index] as () => void)()
    return null
  },
  startGestureTransition: () => null,
  stopViewTransition: () => {},
  addViewTransitionFinishedListener: (_transition: unknown, callback: () => void) => callback(),
  createViewTransitionInstance: () => null,
  getCurrentGestureOffset: () => 0,
  cloneMutableInstance: (instance: HostNode) => instance,
  cloneMutableTextInstance: (instance: HostNode) => instance,
  cloneRootViewTransitionContainer: () => ({ children: [] }),
  removeRootViewTransitionClone: () => {},
  createFragmentInstance: () => null,
  updateFragmentInstanceFiber: () => {},
  commitNewChildToFragmentInstance: () => {},
  deleteChildFromFragmentInstance: () => {},
  rendererPackageName: 'reactor-explorer-tests',
  rendererVersion: '0.0.0',
}

const reconciler = createReconciler(hostConfig as unknown as Parameters<typeof createReconciler>[0])

export interface TestRoot {
  /** Render, or render again with new props. */
  render(node: ReactNode): void
  /** What would be on screen, as HTML-like text. Hidden parts are left out. */
  html(): string
  /** The first element on screen with this prop value, such as an `aria-label`. Call its handlers to act. */
  find(prop: string, value: unknown): HostElement | undefined
  unmount(): void
}

/** A new root. `onError` gets every error that React caught or could not handle. */
export function createTestRoot(onError: (error: unknown) => void = () => {}): TestRoot {
  const container: HostRoot = { children: [] }
  const root = reconciler.createContainer(
    container,
    ConcurrentRoot,
    null,
    false,
    null,
    '',
    onError,
    onError,
    onError,
    // Called when a transition would show the browser's loading indicator. Nothing to show here.
    () => {},
  )
  return {
    render: (node) => reconciler.updateContainer(node, root, null, () => {}),
    html: () => print(container.children),
    find: (prop, value) => findIn(container.children, (node) => node.props[prop] === value),
    unmount: () => reconciler.updateContainer(null, root, null, () => {}),
  }
}

/** Lets React and pending promises run: microtasks, then timers up to `ms`. */
export function settle(ms = 0): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Waits until `check` is true, checking every 20 ms, or until the deadline. The test asserts after,
 * so a wrong screen still fails, at the deadline. React renders on its own queue and can wait up to
 * 300 ms to reveal content, and a busy machine can stall for longer, so a single `settle()` is not
 * enough before an assertion.
 */
export async function waitFor(check: () => boolean, deadlineMs = 3000): Promise<void> {
  const end = Date.now() + deadlineMs
  while (!check() && Date.now() < end) await settle(20)
}
