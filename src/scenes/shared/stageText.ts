/** Words that the stage shows. `{key}` is Cmd on a Mac and Ctrl elsewhere. */
export const STAGE_TEXT = {
  zoomHint: 'To zoom, hold {key} and scroll, or click the model first',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  resetView: 'Reset view',
  parts: 'Parts',
  partsList: 'Parts of the model',
  partsHint: 'Pick a part to look at it closely.',
  wholeView: 'Whole view',
  /** Read out when the camera moves to a part. `{name}` and `{line}` come from its label. */
  showingPart: 'Showing {name}. {line}',
  showingWhole: 'Showing the whole model',
  /** Describes a reactor scene to screen readers. `{name}` is the reactor and `{parts}` its parts. */
  sceneLabel: '{name}, a 3D cutaway model. Parts: {parts}.',
} as const
